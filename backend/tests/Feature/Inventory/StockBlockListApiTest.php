<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;

/*
| Lista de bloqueos de stock (E3.12): GET /inventory/blocks, por defecto los
| activos, dentro del alcance de consulta (REG-005). La usa la pantalla de
| bloquear o desbloquear stock (E3.20) para elegir qué liberar.
*/

function blockListLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function blockListCreate(Warehouse $warehouse, Product $product, Location $location, int $quantity, StockBlockReason $reason = StockBlockReason::Quarantine): StockBlock
{
    return app(BlockStock::class)($warehouse->id, [new BlockItem($product->id, $location->id, $quantity, $reason)], test()->admin->id)[0];
}

/**
 * @return list<int>
 */
function listedBlocks(string $query = ''): array
{
    $response = test()->getJson('/api/v1/inventory/blocks'.($query !== '' ? '?'.$query : ''))->assertOk();

    return array_column($response->json('data'), 'id');
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = blockListLocation($this->central, 'A-01-01');
    $this->b = blockListLocation($this->central, 'B-01-01');
    $this->n = blockListLocation($this->north, 'N-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->nut = Product::factory()->create(['sku' => 'TUE-M8']);
    $this->admin = userWithAccess(Role::Administrator);

    app(LoadInitialStock::class)($this->central->id, [
        new AdjustmentItem($this->bolt->id, $this->a->id, 10),
        new AdjustmentItem($this->bolt->id, $this->b->id, 10),
        new AdjustmentItem($this->nut->id, $this->a->id, 10),
    ], $this->admin->id);
    app(LoadInitialStock::class)($this->north->id, [new AdjustmentItem($this->bolt->id, $this->n->id, 10)], $this->admin->id);

    $this->boltA = blockListCreate($this->central, $this->bolt, $this->a, 4);
    $this->boltA2 = blockListCreate($this->central, $this->bolt, $this->a, 2, StockBlockReason::DamageReview);
    $this->boltB = blockListCreate($this->central, $this->bolt, $this->b, 3);
    $this->nutA = blockListCreate($this->central, $this->nut, $this->a, 5);
    $this->northBlock = blockListCreate($this->north, $this->bolt, $this->n, 1);

    $this->actingAs(userWithAccess(null, [$this->central]));
});

it('lists the active blocks of the visible warehouses with what remains blocked', function () {
    app(UnblockStock::class)((int) $this->boltA->stock?->warehouse_id, [new ReleaseItem($this->boltA->id, 1)], $this->admin->id);
    app(UnblockStock::class)((int) $this->nutA->stock?->warehouse_id, [new ReleaseItem($this->nutA->id)], $this->admin->id);

    $this->getJson('/api/v1/inventory/blocks')
        ->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('data.0.id', $this->boltA->id)
        ->assertJsonPath('data.0.stock_id', $this->boltA->stock_id)
        ->assertJsonPath('data.0.warehouse_id', $this->central->id)
        ->assertJsonPath('data.0.sku', 'TOR-M8')
        ->assertJsonPath('data.0.location_code', 'A-01-01')
        ->assertJsonPath('data.0.quantity', 4)
        ->assertJsonPath('data.0.quantity_released', 1)
        ->assertJsonPath('data.0.quantity_remaining', 3)
        ->assertJsonPath('data.0.status', 'active');

    expect(listedBlocks())->toBe([$this->boltA->id, $this->boltA2->id, $this->boltB->id])
        ->and(listedBlocks('filter[status][]=released'))->toBe([$this->nutA->id])
        ->and(listedBlocks('filter[status]='))->toBe([$this->boltA->id, $this->boltA2->id, $this->boltB->id, $this->nutA->id]);
});

it('filters by stock row, item, location, reason and warehouse', function () {
    expect(listedBlocks("filter[stock_id]={$this->boltA->stock_id}"))->toBe([$this->boltA->id, $this->boltA2->id])
        ->and(listedBlocks("filter[product_id][]={$this->nut->id}"))->toBe([$this->nutA->id])
        ->and(listedBlocks("filter[location_id][]={$this->b->id}"))->toBe([$this->boltB->id])
        ->and(listedBlocks('filter[reason_code][]=damage_review'))->toBe([$this->boltA2->id])
        ->and(listedBlocks('sort=-id'))->toBe([$this->nutA->id, $this->boltB->id, $this->boltA2->id, $this->boltA->id])
        ->and(listedBlocks("filter[warehouse_id][]={$this->north->id}"))->toBe([]);

    $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));

    expect(listedBlocks("filter[warehouse_id][]={$this->north->id}"))->toBe([$this->northBlock->id]);
});

it('rejects an unknown status', function () {
    $this->getJson('/api/v1/inventory/blocks?filter[status][]=lost')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['filter.status.0'], 'errors');
});
