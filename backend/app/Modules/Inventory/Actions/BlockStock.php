<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Support\Facades\DB;

/**
 * Bloqueo de stock (E3.08, REG-026): pone en cuarentena una cantidad de una
 * existencia con un motivo de la lista cerrada, sin moverla. Es distinto de
 * bloquear la ubicación: la ubicación sigue operando y el resto de su stock
 * se mueve con normalidad. Lo bloqueado no se retira ni se reserva hasta que
 * se libera. Equivale al paso de stock libre a bloqueado de SAP (343), sin
 * tipos de stock ni movimiento en el libro (DM-09).
 */
final class BlockStock
{
    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @throws WarehouseInactive
     * @throws ReservedStockNotAvailable
     * @throws InsufficientStock
     */
    public function __invoke(int $warehouseId, int $productId, int $locationId, int $quantity, StockBlockReason $reason, ?string $notes, int $createdBy): StockBlock
    {
        return DB::transaction(
            fn (): StockBlock => $this->ledger->block($warehouseId, $productId, $locationId, $quantity, $reason, $notes, $createdBy),
            attempts: 3,
        );
    }
}
