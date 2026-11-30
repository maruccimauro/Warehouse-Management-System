<?php

use App\Modules\Audit\Contracts\AuditLogger;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\ReserveStock;
use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;
use Tests\Support\RecordingAuditLogger;

/*
| wms:reconcile (E3.13): sin diferencias sale con 0; cada tipo de diferencia
| se informa y sale con 1. Las diferencias se fabrican escribiendo la fila de
| stocks por fuera del motor, que es justamente lo que la conciliación detecta.
*/

function reconcileLoad(Product $product, Location $location, int $quantity): InventoryOperation
{
    return DB::transaction(fn (): InventoryOperation => app(StockLedger::class)->apply(new OperationDraft(
        OperationType::AdjustmentIn,
        $location->warehouse_id,
        test()->user->id,
        [new MovementLine($product->id, $location->id, 561, $quantity)],
        reasonCode: AdjustmentReason::InitialLoad,
    )));
}

function reconcileStock(): Stock
{
    return Stock::query()->where('product_id', test()->product->id)->where('location_id', test()->location->id)->sole();
}

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->warehouse = Warehouse::factory()->create(['code' => 'CENTRAL']);
    $zone = $this->warehouse->zones()->create(['code' => 'ALM', 'name' => 'Almacenamiento', 'type' => ZoneType::Storage]);
    $this->location = $this->warehouse->locations()->create(['zone_id' => $zone->id, 'code' => 'A-01-01']);
    $this->product = Product::factory()->create(['sku' => 'TOR-M8']);
});

it('reports no differences when stocks match the ledger, reservations and blocks', function () {
    reconcileLoad($this->product, $this->location, 10);
    app(ReserveStock::class)($this->warehouse->id, [
        new ReservationLine($this->product->id, $this->location->id, 3, ReservationReference::CustomerOrderItem, 1),
    ], $this->user->id);
    $block = app(BlockStock::class)($this->warehouse->id, [new BlockItem($this->product->id, $this->location->id, 4, StockBlockReason::Quarantine)], $this->user->id)[0];
    app(UnblockStock::class)((int) $block->stock?->warehouse_id, [new ReleaseItem($block->id, 1)], $this->user->id);

    $this->artisan('wms:reconcile')
        ->expectsOutputToContain('sin diferencias')
        ->assertSuccessful();
});

it('reports no differences on an empty inventory', function () {
    $this->artisan('wms:reconcile')->assertSuccessful();
});

it('reports on hand that differs from the sum of the ledger', function () {
    reconcileLoad($this->product, $this->location, 10);
    DB::table('stocks')->where('id', reconcileStock()->id)->update(['quantity_on_hand' => 7]);

    $this->artisan('wms:reconcile')
        ->expectsOutputToContain('1 existencias con diferencias')
        ->expectsOutputToContain('7 / 10')
        ->assertFailed();
});

it('reports reserved stock that differs from the active reservations', function () {
    reconcileLoad($this->product, $this->location, 10);
    app(ReserveStock::class)($this->warehouse->id, [
        new ReservationLine($this->product->id, $this->location->id, 3, ReservationReference::CustomerOrderItem, 1),
    ], $this->user->id);
    DB::table('stocks')->where('id', reconcileStock()->id)->update(['quantity_reserved' => 5]);

    $this->artisan('wms:reconcile')
        ->expectsOutputToContain('5 / 3')
        ->assertFailed();
});

it('reports blocked stock that differs from what remains of the active blocks', function () {
    reconcileLoad($this->product, $this->location, 10);
    $block = app(BlockStock::class)($this->warehouse->id, [new BlockItem($this->product->id, $this->location->id, 4, StockBlockReason::Quarantine)], $this->user->id)[0];
    app(UnblockStock::class)((int) $block->stock?->warehouse_id, [new ReleaseItem($block->id, 1)], $this->user->id);
    DB::table('stocks')->where('id', reconcileStock()->id)->update(['quantity_blocked' => 4]);

    $this->artisan('wms:reconcile')
        ->expectsOutputToContain('4 / 3')
        ->assertFailed();
});

it('reports an operation without its audit record', function () {
    // Sin el logger real la operación queda sin inventory_operation.created;
    // con el contrato reemplazado, tests/Pest.php no exige INV-012 al final.
    app()->instance(AuditLogger::class, new RecordingAuditLogger);
    $operation = reconcileLoad($this->product, $this->location, 10);

    $this->artisan('wms:reconcile')
        ->expectsOutputToContain('1 operaciones sin registro de auditoría')
        ->expectsOutputToContain((string) $operation->number)
        ->assertFailed();
});
