<?php

namespace App\Modules\Inventory\Console;

use App\Modules\Inventory\Data\StockDiscrepancy;
use App\Modules\Inventory\Services\InventoryReconciliation;
use Illuminate\Console\Command;

/**
 * Conciliación del inventario (E3.13): informa las existencias cuyas
 * cantidades no coinciden con el libro, las reservas o los bloqueos activos,
 * y las operaciones sin auditoría. Sale con código 1 si encuentra alguna
 * diferencia, para que el CI y un control programado la detecten. Solo lee.
 */
final class ReconcileInventory extends Command
{
    protected $signature = 'wms:reconcile';

    protected $description = 'Verifica que las existencias coincidan con el libro, las reservas y los bloqueos activos, y que toda operación esté auditada.';

    public function handle(InventoryReconciliation $reconciliation): int
    {
        $stocks = $reconciliation->stockDiscrepancies();
        $operations = $reconciliation->unauditedOperations();

        if ($stocks === [] && $operations === []) {
            $this->components->info('Inventario conciliado: sin diferencias.');

            return self::SUCCESS;
        }

        if ($stocks !== []) {
            $this->components->error(count($stocks).' existencias con diferencias (guardado / esperado).');
            $this->table(
                ['Existencia', 'Depósito', 'Ubicación', 'SKU', 'Físico', 'Reservado', 'Bloqueado'],
                array_map(fn (StockDiscrepancy $row): array => [
                    $row->stockId,
                    $row->warehouseCode,
                    $row->locationCode,
                    $row->sku,
                    self::pair($row->onHand, $row->ledgerOnHand),
                    self::pair($row->reserved, $row->activeReserved),
                    self::pair($row->blocked, $row->activeBlocked),
                ], $stocks),
            );
        }

        if ($operations !== []) {
            $this->components->error(count($operations).' operaciones sin registro de auditoría (INV-012).');
            $this->table(['Operación'], array_map(fn (int $number): array => [$number], $operations));
        }

        return self::FAILURE;
    }

    private static function pair(int $recorded, int $expected): string
    {
        return $recorded === $expected ? (string) $recorded : "{$recorded} / {$expected}";
    }
}
