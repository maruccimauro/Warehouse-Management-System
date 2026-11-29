<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Exceptions\StockBlockNotActive;
use App\Modules\Inventory\Exceptions\StockBlockReleaseExceedsRemaining;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Support\Facades\DB;

/**
 * Liberación de un bloqueo de stock (E3.08, REG-026): devuelve al disponible
 * la cantidad indicada, o lo que le queda al bloqueo si no se indica. Se
 * libera en una o varias veces hasta agotarlo, como el paso de stock
 * bloqueado a libre de SAP (344). Lo que pase con lo que sigue bloqueado (por
 * ejemplo, darlo de baja por daño) es otra operación.
 */
final class UnblockStock
{
    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @throws WarehouseInactive
     * @throws StockBlockNotActive
     * @throws StockBlockReleaseExceedsRemaining
     */
    public function __invoke(StockBlock $block, ?int $quantity, int $releasedBy): StockBlock
    {
        return DB::transaction(
            fn (): StockBlock => $this->ledger->unblock($block->id, $quantity, $releasedBy),
            attempts: 3,
        );
    }
}
