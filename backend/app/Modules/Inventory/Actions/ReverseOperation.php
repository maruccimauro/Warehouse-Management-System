<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\LocationBlocked;
use App\Modules\Inventory\Exceptions\OperationNotReversible;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Exceptions\ReversalExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Reversión desde el libro (E3.09, REG-012, ADR-013): una operación reversal
 * nueva, con motivo, que devuelve por posición y por cantidad lo que movió una
 * transferencia, un ajuste o una carga inicial, también un ajuste aprobado por
 * solicitud (la solicitud aprueba, no tiene cantidades propias). Se repite
 * hasta agotar el saldo de cada posición; sin posiciones revierte el saldo de
 * todas. La operación original no cambia: muestra original, revertido y neto.
 * Equivale a la anulación por posición de un documento de material de SAP
 * (MBST), con 932, 552, 562, 711 y 712 como códigos de anulación.
 *
 * Las dos líneas de una posición de transferencia se revierten juntas y por
 * la misma cantidad. Cada línea conserva la posición del original. La
 * validación del saldo por posición da el error con la posición; la garantía
 * ante reversiones simultáneas es el trigger, que bloquea la línea original
 * (nivel 5 de ADR-003). StockLedger valida el resto: depósito activo,
 * ubicaciones activas (INV-009) y que la línea que retira no deje stock
 * negativo ni tome lo comprometido (INV-001, INV-005); no valida capacidad.
 */
final class ReverseOperation
{
    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @param  list<ReversalItem>|null  $items  null revierte el saldo de todas las posiciones
     *
     * @throws OperationNotReversible
     * @throws ReversalExceedsRemaining
     * @throws WarehouseInactive
     * @throws LocationBlocked
     * @throws InsufficientStock
     * @throws ReservedStockNotAvailable
     */
    public function __invoke(InventoryOperation $operation, ?array $items, string $notes, int $performedBy, ?string $idempotencyKey = null): InventoryOperation
    {
        if (trim($notes) === '') {
            throw new LogicException('Una reversión lleva motivo.');
        }

        return DB::transaction(function () use ($operation, $items, $notes, $performedBy, $idempotencyKey): InventoryOperation {
            $positions = self::positions($operation);
            $lines = [];

            foreach (self::selection($positions, $items) as [$itemNumber, $quantity]) {
                /** @var Collection<int, StockMovement> $movements */
                $movements = $positions->get($itemNumber) ?? throw new LogicException("La operación no tiene la posición {$itemNumber}.");

                foreach ($movements as $movement) {
                    $code = $movement->movementType()->reversal_code ?? throw new LogicException("El código {$movement->movement_code} no tiene código de reversión.");
                    $lines[] = new MovementLine(
                        $movement->product_id,
                        $movement->location_id,
                        $code,
                        $movement->delta > 0 ? -$quantity : $quantity,
                        reversesMovementId: $movement->id,
                        itemNumber: $itemNumber,
                    );
                }
            }

            return $this->ledger->apply(new OperationDraft(
                type: OperationType::Reversal,
                warehouseId: $operation->warehouse_id,
                performedBy: $performedBy,
                lines: $lines,
                reversesOperationId: $operation->id,
                notes: trim($notes),
                idempotencyKey: $idempotencyKey,
            ));
        }, attempts: 3);
    }

    /**
     * Saldo sin revertir de una posición: la cantidad original menos lo ya
     * revertido. En una transferencia las dos líneas tienen el mismo saldo.
     *
     * @param  Collection<int, StockMovement>  $movements
     */
    public static function remaining(Collection $movements): int
    {
        /** @var StockMovement $line */
        $line = $movements->first();

        $reversed = $line->getAttribute('reversals_sum_delta');

        return abs($line->delta) - abs(is_numeric($reversed) ? (int) $reversed : 0);
    }

    /**
     * Líneas de la operación agrupadas por posición, con lo revertido de cada
     * una. Rechaza lo que no se revierte desde el libro.
     *
     * @return Collection<int, Collection<int, StockMovement>>
     */
    private static function positions(InventoryOperation $operation): Collection
    {
        if (! $operation->type->reversibleFromLedger()) {
            throw new OperationNotReversible($operation);
        }

        $movements = StockMovement::query()
            ->where('operation_id', $operation->id)
            ->withSum('reversals', 'delta')
            ->orderBy('item_number')
            ->orderBy('id')
            ->get();

        if ($movements->contains(fn (StockMovement $movement): bool => $movement->reservation_id !== null)) {
            throw new OperationNotReversible($operation);
        }

        /** @var Collection<int, Collection<int, StockMovement>> */
        return $movements->toBase()->groupBy('item_number');
    }

    /**
     * Posiciones y cantidades a revertir. Sin posiciones, todas las que tienen
     * saldo; sin cantidad, el saldo de la posición. Una cantidad que supera el
     * saldo, o una posición sin saldo, es REVERSAL_EXCEEDS_REMAINING.
     *
     * @param  Collection<int, Collection<int, StockMovement>>  $positions
     * @param  list<ReversalItem>|null  $items
     * @return list<array{int, int}>
     */
    private static function selection(Collection $positions, ?array $items): array
    {
        if ($items === null) {
            $selection = [];

            foreach ($positions as $itemNumber => $movements) {
                if (($remaining = self::remaining($movements)) > 0) {
                    $selection[] = [(int) $itemNumber, $remaining];
                }
            }

            if ($selection === []) {
                $first = (int) $positions->keys()->first();

                throw new ReversalExceedsRemaining(item: $first, remaining: 0, requested: 0);
            }

            return $selection;
        }

        if ($items === []) {
            throw new LogicException('Una reversión por posiciones indica al menos una.');
        }

        $selection = [];

        foreach ($items as $item) {
            $movements = $positions->get($item->itemNumber) ?? throw new LogicException("La operación no tiene la posición {$item->itemNumber}.");
            $remaining = self::remaining($movements);
            $quantity = $item->quantity ?? $remaining;

            if ($quantity <= 0 || $quantity > $remaining) {
                throw new ReversalExceedsRemaining(item: $item->itemNumber, remaining: $remaining, requested: $quantity);
            }

            $selection[] = [$item->itemNumber, $quantity];
        }

        return $selection;
    }
}
