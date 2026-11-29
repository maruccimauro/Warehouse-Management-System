<?php

namespace Tests\Support;

use App\Modules\Inventory\Data\StockDiscrepancy;
use App\Modules\Inventory\Services\InventoryReconciliation;
use PHPUnit\Framework\Assert;

/**
 * La conciliación de wms:reconcile como aserción (E3.13): las existencias
 * coinciden con el libro, las reservas y los bloqueos activos, y toda
 * operación tiene su auditoría.
 */
final class ReconciledInventory
{
    public static function assertReconciled(string $context = ''): void
    {
        $reconciliation = app(InventoryReconciliation::class);
        $prefix = $context === '' ? '' : "{$context}: ";

        Assert::assertSame([], array_map(
            fn (StockDiscrepancy $row): string => sprintf(
                'existencia %d (%s, %s, %s): físico %d / %d, reservado %d / %d, bloqueado %d / %d',
                $row->stockId, $row->warehouseCode, $row->locationCode, $row->sku,
                $row->onHand, $row->ledgerOnHand, $row->reserved, $row->activeReserved, $row->blocked, $row->activeBlocked,
            ),
            $reconciliation->stockDiscrepancies(),
        ), "{$prefix}existencias con diferencias (guardado / esperado).");

        Assert::assertSame([], $reconciliation->unauditedOperations(), "{$prefix}operaciones sin registro de auditoría (INV-012).");
    }
}
