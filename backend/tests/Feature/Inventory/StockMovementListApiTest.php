<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\TransferStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\TransferItem;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/*
| Lista de movimientos del libro (E3.12, D5 del plan de E3): GET
| /inventory/movements por cursor sobre (created_at, id), sin total, dentro
| del alcance de consulta (REG-005).
*/

function movementListLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

/**
 * Líneas de la respuesta como "código SKU@ubicación delta".
 *
 * @return list<string>
 */
function movementLines(TestResponse $response): array
{
    return array_map(
        fn (array $line): string => "{$line['movement_code']} {$line['sku']}@{$line['location_code']} {$line['delta']}",
        $response->json('data'),
    );
}

function listedMovements(string $query = ''): array
{
    return movementLines(test()->getJson('/api/v1/inventory/movements'.($query !== '' ? '?'.$query : ''))->assertOk());
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = movementListLocation($this->central, 'A-01-01');
    $this->b = movementListLocation($this->central, 'B-01-01');
    $this->n = movementListLocation($this->north, 'N-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->nut = Product::factory()->create(['sku' => 'TUE-M8']);
    $this->admin = userWithAccess(Role::Administrator);

    $this->load = app(LoadInitialStock::class)($this->central->id, [
        new AdjustmentItem($this->bolt->id, $this->a->id, 10),
        new AdjustmentItem($this->nut->id, $this->a->id, 8),
    ], $this->admin->id);
    $this->transfer = app(TransferStock::class)($this->central->id, [
        new TransferItem($this->bolt->id, $this->a->id, $this->b->id, 6),
    ], $this->admin->id);
    $this->northLoad = app(LoadInitialStock::class)($this->north->id, [new AdjustmentItem($this->bolt->id, $this->n->id, 3)], $this->admin->id);

    // Las pruebas corren en una transacción: now() es el mismo para todas las
    // líneas, como dentro de una operación. El orden lo desempata el id.
    $this->actingAs(userWithAccess(null, [$this->central]));
});

it('lists the lines of the visible warehouses, newest first, with their operation and without total', function () {
    $response = $this->getJson('/api/v1/inventory/movements')->assertOk();

    expect(movementLines($response))->toBe([
        '931 TOR-M8@B-01-01 6',
        '931 TOR-M8@A-01-01 -6',
        '561 TUE-M8@A-01-01 8',
        '561 TOR-M8@A-01-01 10',
    ]);

    $response->assertJsonMissingPath('meta.total')
        ->assertJsonPath('meta.next_cursor', null)
        ->assertJsonPath('data.0.operation_id', $this->transfer->id)
        ->assertJsonPath('data.0.operation_number', $this->transfer->formattedNumber())
        ->assertJsonPath('data.0.operation_type', 'transfer')
        ->assertJsonPath('data.0.performed_by', $this->admin->id)
        ->assertJsonPath('data.0.warehouse_id', $this->central->id)
        ->assertJsonPath('data.0.warehouse_code', 'CENTRAL')
        ->assertJsonPath('data.0.product_name', $this->bolt->name)
        ->assertJsonPath('data.0.base_uom_code', $this->bolt->baseUom->code)
        ->assertJsonPath('data.0.movement_name', 'Transferencia, entrada')
        ->assertJsonPath('data.1.movement_name', 'Transferencia, salida')
        ->assertJsonPath('data.0.performed_by_username', $this->admin->username)
        ->assertJsonPath('data.0.balance_after', 6)
        ->assertJsonPath('data.0.direction', 'in');
});

it('walks the ledger forward and back by cursor without repeating or skipping lines in the same instant', function () {
    $first = $this->getJson('/api/v1/inventory/movements?per_page=3')->assertOk();
    $second = $this->getJson((string) $first->json('links.next'))->assertOk();
    $back = $this->getJson((string) $second->json('links.prev'))->assertOk();

    expect(movementLines($first))->toBe(['931 TOR-M8@B-01-01 6', '931 TOR-M8@A-01-01 -6', '561 TUE-M8@A-01-01 8'])
        ->and(movementLines($second))->toBe(['561 TOR-M8@A-01-01 10'])
        ->and(movementLines($back))->toBe(movementLines($first));
});

it('filters by warehouse, item, location, movement code, user and operation', function () {
    $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));

    $selection = fn (string $field, array ...$entries): string => http_build_query(['filter' => [$field => $entries]]);
    $sku = $selection('sku', ['option' => 'EQ', 'low' => 'TUE-M8']);
    $location = $selection('location_code', ['option' => 'CP', 'low' => 'B-*']);

    expect(listedMovements("filter[warehouse_id][]={$this->north->id}"))->toBe(['561 TOR-M8@N-01-01 3'])
        ->and(listedMovements($selection('warehouse_code', ['option' => 'CP', 'low' => 'NOR*'])))->toBe(['561 TOR-M8@N-01-01 3'])
        ->and(listedMovements($selection('movement_code', ['option' => 'BT', 'low' => '900', 'high' => '999'])))->toBe(['931 TOR-M8@B-01-01 6', '931 TOR-M8@A-01-01 -6'])
        ->and(listedMovements($selection('movement_code', ['sign' => 'E', 'option' => 'EQ', 'low' => '561'])))->toBe(['931 TOR-M8@B-01-01 6', '931 TOR-M8@A-01-01 -6'])
        ->and(listedMovements($selection('username', ['option' => 'EQ', 'low' => $this->admin->username])))->toHaveCount(5)
        ->and(listedMovements($selection('username', ['option' => 'EQ', 'low' => 'NADIE'])))->toBe([])
        ->and(listedMovements($sku))->toBe(['561 TUE-M8@A-01-01 8'])
        ->and(listedMovements("filter[product_id][]={$this->nut->id}"))->toBe(['561 TUE-M8@A-01-01 8'])
        ->and(listedMovements($location))->toBe(['931 TOR-M8@B-01-01 6'])
        ->and(listedMovements("filter[location_id][]={$this->b->id}"))->toBe(['931 TOR-M8@B-01-01 6'])
        ->and(listedMovements("filter[performed_by][]={$this->admin->id}"))->toHaveCount(5)
        ->and(listedMovements("filter[performed_by][]={$this->admin->id}0"))->toBe([])
        ->and(listedMovements("filter[operation_id]={$this->load->id}&sort=created_at"))->toBe(['561 TOR-M8@A-01-01 10', '561 TUE-M8@A-01-01 8']);
});

it('rejects a movement code that is not a number', function () {
    $this->getJson('/api/v1/inventory/movements?'.http_build_query(['filter' => ['movement_code' => [['option' => 'CP', 'low' => '9*']]]]))
        ->assertStatus(422)
        ->assertJsonValidationErrors(['filter.movement_code.0.option'], 'errors');
});

it('returns nothing for a warehouse outside the query scope', function () {
    expect(listedMovements("filter[warehouse_id][]={$this->north->id}"))->toBe([]);
});

it('filters by the day of the movement', function () {
    DB::statement('ALTER TABLE stock_movements DISABLE TRIGGER stock_movements_prevent_mutation');
    DB::table('stock_movements')->where('operation_id', $this->load->id)->update(['created_at' => '2026-11-10 12:00:00+00']);
    DB::table('stock_movements')->where('operation_id', $this->transfer->id)->update(['created_at' => '2026-11-12 12:00:00+00']);
    DB::statement('ALTER TABLE stock_movements ENABLE TRIGGER stock_movements_prevent_mutation');

    $range = http_build_query(['filter' => ['created_at' => [['option' => 'BT', 'low' => '2026-11-10', 'high' => '2026-11-11']]]]);

    expect(listedMovements($range))->toBe(['561 TUE-M8@A-01-01 8', '561 TOR-M8@A-01-01 10']);
});

it('accepts a cursor in both directions of the same order and rejects one that does not decode', function () {
    $first = $this->getJson('/api/v1/inventory/movements?per_page=1')->assertOk();
    $cursor = (string) $first->json('meta.next_cursor');

    // Un cursor sirve para ambos sentidos del mismo orden.
    $this->getJson('/api/v1/inventory/movements?per_page=1&sort=created_at&cursor='.$cursor)->assertOk();

    $this->getJson('/api/v1/inventory/movements?cursor=abc')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['cursor'], 'errors');
});
