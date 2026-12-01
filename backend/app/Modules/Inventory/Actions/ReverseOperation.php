<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\LocationBlocked;
use App\Modules\Inventory\Exceptions\OperationNotReversible;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Exceptions\ReversalExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\OperationReversal;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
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
 * Esta Action es la guarda del libro: solo tipos reversibleFromLedger() y sin
 * líneas que consumieron una reserva (esas se revierten desde su documento).
 * La selección por posición, la validación del saldo y el borrador son de
 * OperationReversal, que comparten las reversiones de documentos: las dos
 * líneas de una posición de transferencia se revierten juntas y por la misma
 * cantidad, y cada línea conserva la posición del original. StockLedger valida
 * el resto: depósito activo, ubicaciones activas (INV-009) y que la línea que
 * retira no deje stock negativo ni tome lo comprometido (INV-001, INV-005); no
 * valida capacidad.
 */
final class ReverseOperation
{
    public function __construct(
        private readonly StockLedger $ledger,
        private readonly OperationReversal $reversal,
    ) {}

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
            if (! $operation->type->reversibleFromLedger()) {
                throw new OperationNotReversible($operation);
            }

            $movements = $this->reversal->movements($operation);

            if ($movements->contains(fn (StockMovement $movement): bool => $movement->reservation_id !== null)) {
                throw new OperationNotReversible($operation);
            }

            return $this->ledger->apply($this->reversal->draft(
                $operation,
                $this->reversal->byItem($movements, $items),
                $notes,
                $performedBy,
                $idempotencyKey,
            ));
        }, attempts: 3);
    }
}
