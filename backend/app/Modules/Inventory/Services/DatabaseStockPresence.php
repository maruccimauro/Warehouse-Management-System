<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Inventory\Models\Stock;
use App\Modules\Warehouse\Contracts\StockPresence;

/**
 * Implementación de StockPresence sobre la tabla stocks. Stock físico es
 * quantity_on_hand mayor que cero: lo reservado y lo bloqueado están dentro
 * de él (stocks_committed_within_on_hand_check), y una existencia en cero
 * queda como fila sin stock. Usa stocks_allocation_index, que empieza por
 * warehouse_id, y stocks_location_id_index.
 */
final class DatabaseStockPresence implements StockPresence
{
    public function inWarehouse(int $warehouseId): bool
    {
        return Stock::query()->where('warehouse_id', $warehouseId)->where('quantity_on_hand', '>', 0)->exists();
    }

    public function inLocation(int $locationId): bool
    {
        return Stock::query()->where('location_id', $locationId)->where('quantity_on_hand', '>', 0)->exists();
    }
}
