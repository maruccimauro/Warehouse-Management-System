<?php

use App\Modules\Catalog\Models\Category;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\ReserveStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;

/*
| Lista de stock (E3.12): GET /inventory/stocks con físico, reservado,
| bloqueado y disponible, dentro del alcance de consulta (REG-005).
*/

function stockListLocation(Warehouse $warehouse, string $zone, string $code): Location
{
    $zoneModel = $warehouse->zones()->firstOrCreate(['code' => $zone], ['name' => "Zona {$zone}", 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zoneModel->id, 'code' => $code]);
}

/**
 * @return list<string>
 */
function listedStocks(string $query = ''): array
{
    $response = test()->getJson('/api/v1/inventory/stocks'.($query !== '' ? '?'.$query : ''))->assertOk();

    return array_map(fn (array $row): string => "{$row['sku']}@{$row['location_code']}", $response->json('data'));
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = stockListLocation($this->central, 'ALM', 'A-01-01');
    $this->b = stockListLocation($this->central, 'PIC', 'B-01-01');
    $this->n = stockListLocation($this->north, 'ALM', 'N-01-01');

    $this->hardware = Category::query()->create(['name' => 'Ferretería']);
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8', 'name' => 'Tornillo M8', 'barcode' => '4006381333931', 'category_id' => $this->hardware->id]);
    $this->nut = Product::factory()->create(['sku' => 'TUE-M8', 'name' => 'Tuerca M8']);

    $admin = userWithAccess(Role::Administrator);
    app(LoadInitialStock::class)($this->central->id, [
        new AdjustmentItem($this->bolt->id, $this->a->id, 10),
        new AdjustmentItem($this->bolt->id, $this->b->id, 5),
        new AdjustmentItem($this->nut->id, $this->a->id, 7),
    ], $admin->id);
    app(LoadInitialStock::class)($this->north->id, [new AdjustmentItem($this->bolt->id, $this->n->id, 3)], $admin->id);

    app(ReserveStock::class)($this->central->id, [
        new ReservationLine($this->bolt->id, $this->a->id, 2, ReservationReference::CustomerOrderItem, 1),
    ], $admin->id);
    app(BlockStock::class)($this->central->id, [new BlockItem($this->bolt->id, $this->a->id, 3, StockBlockReason::Quarantine)], $admin->id);

    // Sin rol: la consulta no exige permiso, solo el depósito asignado.
    $this->actingAs(userWithAccess(null, [$this->central]));
});

it('lists the stock of the visible warehouses with on hand, reserved, blocked and available', function () {
    $stock = Stock::query()->where('product_id', $this->bolt->id)->where('location_id', $this->a->id)->firstOrFail();

    $this->getJson('/api/v1/inventory/stocks')
        ->assertOk()
        ->assertJsonPath('meta.total', 3)
        ->assertJsonPath('data.0', [
            'id' => $stock->id,
            'warehouse_id' => $this->central->id,
            'warehouse_code' => 'CENTRAL',
            'product_id' => $this->bolt->id,
            'sku' => 'TOR-M8',
            'product_name' => 'Tornillo M8',
            'base_uom_code' => 'UN',
            'location_id' => $this->a->id,
            'location_code' => 'A-01-01',
            'zone_id' => $this->a->zone_id,
            'zone_code' => 'ALM',
            'quantity_on_hand' => 10,
            'quantity_reserved' => 2,
            'quantity_blocked' => 3,
            'quantity_available' => 5,
            'last_movement_at' => $stock->last_movement_at?->toJSON(),
        ]);

    expect(listedStocks())->toBe(['TOR-M8@A-01-01', 'TOR-M8@B-01-01', 'TUE-M8@A-01-01']);
});

it('includes every warehouse with warehouses.view_all and filters them as a multiple selection', function () {
    $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));

    expect(listedStocks('sort=warehouse_code'))->toBe(['TOR-M8@A-01-01', 'TOR-M8@B-01-01', 'TUE-M8@A-01-01', 'TOR-M8@N-01-01'])
        ->and(listedStocks("filter[warehouse_id][]={$this->north->id}"))->toBe(['TOR-M8@N-01-01'])
        ->and(listedStocks("filter[warehouse_id][]={$this->north->id}&filter[warehouse_id][]={$this->central->id}"))->toHaveCount(4);
});

it('filters warehouses and zones by code with selection criteria', function () {
    $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));
    $north = http_build_query(['filter' => ['warehouse_code' => [['option' => 'CP', 'low' => 'NOR*']]]]);
    $notCentral = http_build_query(['filter' => ['warehouse_code' => [['sign' => 'E', 'option' => 'EQ', 'low' => 'CENTRAL']]]]);
    $storage = http_build_query(['filter' => ['zone_code' => [['option' => 'EQ', 'low' => 'ALM']]]]);

    expect(listedStocks($north))->toBe(['TOR-M8@N-01-01'])
        ->and(listedStocks($notCentral))->toBe(['TOR-M8@N-01-01'])
        // La zona ALM de cada depósito.
        ->and(listedStocks($storage.'&sort=warehouse_code'))->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01', 'TOR-M8@N-01-01'])
        ->and(listedStocks('sort=zone_code&'.http_build_query(['filter' => ['warehouse_code' => [['option' => 'EQ', 'low' => 'CENTRAL']]]])))
        ->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01', 'TOR-M8@B-01-01']);
});

it('returns nothing for a warehouse outside the query scope', function () {
    expect(listedStocks("filter[warehouse_id][]={$this->north->id}"))->toBe([]);
});

it('filters by item, location, zone and category', function () {
    $sku = http_build_query(['filter' => ['sku' => [['option' => 'CP', 'low' => 'TUE*']]]]);
    $location = http_build_query(['filter' => ['location_code' => [['option' => 'EQ', 'low' => 'B-01-01']]]]);

    expect(listedStocks($sku))->toBe(['TUE-M8@A-01-01'])
        ->and(listedStocks('filter[barcode]=4006381333931'))->toBe(['TOR-M8@A-01-01', 'TOR-M8@B-01-01'])
        ->and(listedStocks("filter[product_id][]={$this->nut->id}"))->toBe(['TUE-M8@A-01-01'])
        ->and(listedStocks($location))->toBe(['TOR-M8@B-01-01'])
        ->and(listedStocks("filter[location_id][]={$this->a->id}"))->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01'])
        ->and(listedStocks("filter[zone_id][]={$this->b->zone_id}"))->toBe(['TOR-M8@B-01-01'])
        ->and(listedStocks("filter[category_id][]={$this->hardware->id}"))->toBe(['TOR-M8@A-01-01', 'TOR-M8@B-01-01']);
});

it('sorts by location code and by on hand quantity', function () {
    expect(listedStocks('sort=location_code'))->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01', 'TOR-M8@B-01-01'])
        ->and(listedStocks('sort=-quantity_on_hand'))->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01', 'TOR-M8@B-01-01']);
});

it('leaves out the stock rows that went down to zero unless asked for', function () {
    app(AdjustStock::class)($this->central->id, MovementDirection::Out, AdjustmentReason::Loss, [
        new AdjustmentItem($this->bolt->id, $this->b->id, 5),
    ], userWithAccess(Role::Administrator)->id);

    expect(listedStocks())->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01'])
        ->and(listedStocks('filter[include_empty]=1'))->toBe(['TOR-M8@A-01-01', 'TOR-M8@B-01-01', 'TUE-M8@A-01-01'])
        ->and(listedStocks('filter[include_empty]=0'))->toBe(['TOR-M8@A-01-01', 'TUE-M8@A-01-01']);
});

it('requires a session', function () {
    auth()->logout();
    $this->app['auth']->forgetGuards();

    $this->getJson('/api/v1/inventory/stocks')->assertUnauthorized();
});
