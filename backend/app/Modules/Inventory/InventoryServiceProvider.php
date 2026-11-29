<?php

namespace App\Modules\Inventory;

use App\Modules\Inventory\Console\ReconcileInventory;
use App\Modules\Inventory\Exceptions\AdjustmentItemNotPending;
use App\Modules\Inventory\Exceptions\ReversalExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Models\StockAdjustmentItem;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Inventory\Policies\InventoryOperationPolicy;
use App\Modules\Inventory\Policies\StockAdjustmentPolicy;
use App\Modules\Inventory\Policies\StockBlockPolicy;
use App\Modules\Inventory\Services\DatabaseStockPresence;
use App\Modules\Warehouse\Contracts\StockPresence;
use App\Shared\Providers\ModuleServiceProvider;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\Route;

/**
 * Módulo Inventory: Existencias y libro de movimientos. Única puerta de escritura sobre stocks y stock_movements: los demás módulos invocan sus Actions.
 */
class InventoryServiceProvider extends ModuleServiceProvider
{
    /**
     * REVERSAL_LINE_MISMATCH y REVERSAL_LINE_WITHOUT_ORIGINAL no se traducen:
     * una línea de reversión mal armada es un error de programación de
     * ReverseOperation y responde 500. ADJUSTMENT_ITEM_NOT_PENDING lo valida
     * antes AdjustmentItemDecision bajo bloqueo; el trigger es el respaldo.
     */
    protected array $triggerErrors = [
        'REVERSAL_EXCEEDS_REMAINING' => ReversalExceedsRemaining::class,
        'ADJUSTMENT_ITEM_NOT_PENDING' => AdjustmentItemNotPending::class,
    ];

    /**
     * Inventory implementa la consulta de stock que Warehouse define para sus
     * bajas lógicas (REG-015).
     *
     * @var array<class-string, class-string>
     */
    public array $singletons = [
        StockPresence::class => DatabaseStockPresence::class,
    ];

    protected array $policies = [
        InventoryOperation::class => InventoryOperationPolicy::class,
        StockAdjustment::class => StockAdjustmentPolicy::class,
        StockBlock::class => StockBlockPolicy::class,
    ];

    public function boot(): void
    {
        parent::boot();

        Route::model('adjustment', StockAdjustment::class);
        Route::model('block', StockBlock::class);
        Route::model('operation', InventoryOperation::class);

        if ($this->app->runningInConsole()) {
            $this->commands([ReconcileInventory::class]);
        }

        // Alias estables para las columnas polimórficas (audit_logs.auditable_type).
        // Identity activa enforceMorphMap: un modelo sin alias no se puede auditar.
        Relation::morphMap([
            'stock' => Stock::class,
            'inventory_operation' => InventoryOperation::class,
            'stock_movement' => StockMovement::class,
            'stock_reservation' => StockReservation::class,
            'stock_block' => StockBlock::class,
            StockAdjustment::REFERENCE_TYPE => StockAdjustment::class,
            'stock_adjustment_item' => StockAdjustmentItem::class,
        ]);
    }
}
