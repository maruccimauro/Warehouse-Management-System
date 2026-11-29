<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Data\StockDiscrepancy;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Conciliación del inventario (E3.13, ADR-002, INV-012): verifica que las
 * cantidades guardadas en stocks coincidan con lo que las respalda y que toda
 * operación tenga su auditoría. Solo lee; la usa el comando wms:reconcile.
 *
 * Las tres cantidades de una existencia se comparan en una sola sentencia:
 * en PostgreSQL una sentencia ve una única instantánea, así que una operación
 * que se confirma mientras corre la conciliación no produce una diferencia
 * falsa entre el libro y la fila.
 */
final class InventoryReconciliation
{
    /**
     * Existencias con alguna cantidad distinta de la que la respalda, por id.
     *
     * @return list<StockDiscrepancy>
     */
    public function stockDiscrepancies(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT s.id, w.code AS warehouse_code, l.code AS location_code, p.sku,
                   s.quantity_on_hand, COALESCE(m.total, 0) AS ledger_on_hand,
                   s.quantity_reserved, COALESCE(r.total, 0) AS active_reserved,
                   s.quantity_blocked, COALESCE(b.total, 0) AS active_blocked
              FROM stocks s
              JOIN warehouses w ON w.id = s.warehouse_id
              JOIN locations l ON l.id = s.location_id
              JOIN products p ON p.id = s.product_id
              LEFT JOIN (SELECT stock_id, SUM(delta) AS total FROM stock_movements GROUP BY stock_id) m ON m.stock_id = s.id
              LEFT JOIN (SELECT stock_id, SUM(quantity) AS total FROM stock_reservations WHERE status = 'active' GROUP BY stock_id) r ON r.stock_id = s.id
              LEFT JOIN (SELECT stock_id, SUM(quantity - quantity_released) AS total FROM stock_blocks WHERE status = 'active' GROUP BY stock_id) b ON b.stock_id = s.id
             WHERE s.quantity_on_hand <> COALESCE(m.total, 0)
                OR s.quantity_reserved <> COALESCE(r.total, 0)
                OR s.quantity_blocked <> COALESCE(b.total, 0)
             ORDER BY s.id
            SQL);

        $discrepancies = [];

        foreach ($rows as $row) {
            /** @var object{id: int|string, warehouse_code: string, location_code: string, sku: string, quantity_on_hand: int|string, ledger_on_hand: int|string, quantity_reserved: int|string, active_reserved: int|string, quantity_blocked: int|string, active_blocked: int|string} $row */
            $discrepancies[] = new StockDiscrepancy(
                stockId: (int) $row->id,
                warehouseCode: $row->warehouse_code,
                locationCode: $row->location_code,
                sku: $row->sku,
                onHand: (int) $row->quantity_on_hand,
                ledgerOnHand: (int) $row->ledger_on_hand,
                reserved: (int) $row->quantity_reserved,
                activeReserved: (int) $row->active_reserved,
                blocked: (int) $row->quantity_blocked,
                activeBlocked: (int) $row->active_blocked,
            );
        }

        return $discrepancies;
    }

    /**
     * Números de las operaciones sin su registro inventory_operation.created
     * (INV-012), en orden.
     *
     * @return list<int>
     */
    public function unauditedOperations(): array
    {
        $numbers = DB::table('inventory_operations')
            ->whereNotExists(fn (Builder $query) => $query->from('audit_logs')
                ->where('audit_logs.action', 'inventory_operation.created')
                ->where('audit_logs.auditable_type', 'inventory_operation')
                ->whereColumn('audit_logs.auditable_id', 'inventory_operations.id')
                ->whereColumn('audit_logs.operation_id', 'inventory_operations.id'))
            ->orderBy('number')
            ->pluck('number')
            ->all();

        // number es BIGINT NOT NULL: siempre numérico.
        return array_values(array_map(fn (mixed $number): int => is_numeric($number) ? (int) $number : 0, $numbers));
    }
}
