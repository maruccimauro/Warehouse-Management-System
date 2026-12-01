<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Data\LineReversal;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Exceptions\ReversalExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockMovement;
use Illuminate\Support\Collection;
use LogicException;

/**
 * Núcleo común de la reversión (ADR-013, DM-15): elige las líneas originales y
 * las cantidades, valida el saldo de cada una y arma el borrador reversal que
 * contabiliza StockLedger. No decide qué se puede revertir: esa guarda es de
 * quien lo usa (ReverseOperation para el libro; las Actions de documento para
 * recepción, guardado, pick e inventario).
 *
 * Trabaja por línea, no por par: cada línea elegida genera una línea de
 * reversión con el código de reversión de su tipo de movimiento, el signo
 * opuesto, la línea original y su posición. Así sirve para la forma pareada de
 * una transferencia (byItem revierte juntas la salida y la entrada de la
 * posición) y para las no pareadas, como un guardado que sale una vez del
 * origen y entra en N destinos: su reversión elige los destinos y suma una
 * sola entrada al origen por el total.
 *
 * La validación del saldo da el error con la posición; la garantía ante
 * reversiones simultáneas sigue siendo el trigger
 * stock_movements_validate_reversal, que bloquea la línea original (nivel 5
 * de ADR-003).
 */
final class OperationReversal
{
    /**
     * Líneas de la operación con lo revertido de cada una, por posición y en
     * el orden en que se contabilizaron.
     *
     * @return Collection<int, StockMovement>
     */
    public function movements(InventoryOperation $operation): Collection
    {
        return StockMovement::query()
            ->where('operation_id', $operation->id)
            ->withSum('reversals', 'delta')
            ->orderBy('item_number')
            ->orderBy('id')
            ->get()
            ->toBase();
    }

    /**
     * Saldo sin revertir de una línea: la cantidad original menos lo ya
     * revertido. Requiere la suma cargada por movements().
     */
    public static function remaining(StockMovement $movement): int
    {
        $reversed = $movement->getAttribute('reversals_sum_delta');

        return abs($movement->delta) - abs(is_numeric($reversed) ? (int) $reversed : 0);
    }

    /**
     * Selección por posición, para las operaciones cuyas posiciones se
     * revierten enteras (transferencias y ajustes): cada posición revierte
     * todas sus líneas por la misma cantidad. Sin posiciones, el saldo de
     * todas las que tienen; sin cantidad, el saldo de la posición. Una
     * cantidad que supera el saldo, o una selección sin saldo, es
     * REVERSAL_EXCEEDS_REMAINING.
     *
     * @param  Collection<int, StockMovement>  $movements  de movements()
     * @param  list<ReversalItem>|null  $items  null revierte el saldo de todas las posiciones
     * @return list<LineReversal>
     *
     * @throws ReversalExceedsRemaining
     */
    public function byItem(Collection $movements, ?array $items): array
    {
        /** @var Collection<int, Collection<int, StockMovement>> $positions */
        $positions = $movements->groupBy('item_number');

        if ($items === null) {
            $items = [];

            foreach ($positions as $itemNumber => $lines) {
                if (self::positionRemaining($lines) > 0) {
                    $items[] = new ReversalItem((int) $itemNumber);
                }
            }

            if ($items === []) {
                throw new ReversalExceedsRemaining(item: (int) $positions->keys()->first(), remaining: 0, requested: 0);
            }
        } elseif ($items === []) {
            throw new LogicException('Una reversión por posiciones indica al menos una.');
        }

        $selection = [];

        foreach ($items as $item) {
            $lines = $positions->get($item->itemNumber) ?? throw new LogicException("La operación no tiene la posición {$item->itemNumber}.");
            $remaining = self::positionRemaining($lines);
            $quantity = $item->quantity ?? $remaining;

            if ($quantity <= 0 || $quantity > $remaining) {
                throw new ReversalExceedsRemaining(item: $item->itemNumber, remaining: $remaining, requested: $quantity);
            }

            foreach ($lines as $movement) {
                $selection[] = new LineReversal($movement, $quantity);
            }
        }

        return $selection;
    }

    /**
     * Borrador reversal de las líneas elegidas, que contabiliza StockLedger
     * dentro de la transacción de quien lo llama. Valida el saldo de cada
     * línea; las cantidades de una forma no pareada (la entrada única al
     * origen por la suma de los destinos) las arma quien elige las líneas.
     *
     * @param  list<LineReversal>  $lines
     *
     * @throws ReversalExceedsRemaining
     */
    public function draft(InventoryOperation $operation, array $lines, string $notes, int $performedBy, ?string $idempotencyKey = null): OperationDraft
    {
        if ($lines === []) {
            throw new LogicException('Una reversión revierte al menos una línea.');
        }

        if (trim($notes) === '') {
            throw new LogicException('Una reversión lleva motivo.');
        }

        $draftLines = [];

        foreach ($lines as $line) {
            $movement = $line->movement;

            if ((int) $movement->operation_id !== (int) $operation->id) {
                throw new LogicException("La línea {$movement->id} no pertenece a la operación {$operation->id}.");
            }

            $remaining = self::remaining($movement);

            if ($line->quantity <= 0 || $line->quantity > $remaining) {
                throw new ReversalExceedsRemaining(item: $movement->item_number, remaining: $remaining, requested: $line->quantity);
            }

            $code = $movement->movementType()->reversal_code ?? throw new LogicException("El código {$movement->movement_code} no tiene código de reversión.");

            $draftLines[] = new MovementLine(
                $movement->product_id,
                $movement->location_id,
                $code,
                $movement->delta > 0 ? -$line->quantity : $line->quantity,
                reversesMovementId: $movement->id,
                itemNumber: $movement->item_number,
            );
        }

        return new OperationDraft(
            type: OperationType::Reversal,
            warehouseId: $operation->warehouse_id,
            performedBy: $performedBy,
            lines: $draftLines,
            reversesOperationId: $operation->id,
            notes: trim($notes),
            idempotencyKey: $idempotencyKey,
        );
    }

    /**
     * Saldo de una posición: el menor de sus líneas. En una transferencia las
     * dos líneas tienen el mismo, porque se revierten siempre juntas.
     *
     * @param  Collection<int, StockMovement>  $lines
     */
    private static function positionRemaining(Collection $lines): int
    {
        return (int) $lines->map(fn (StockMovement $movement): int => self::remaining($movement))->min();
    }
}
