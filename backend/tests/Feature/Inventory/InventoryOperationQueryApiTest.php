<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\ReverseOperation;
use App\Modules\Inventory\Actions\TransferStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Data\TransferItem;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;

/*
| Consulta de operaciones del libro (E3.12): GET /inventory/operations y
| GET /inventory/operations/{id}, con original, revertido y neto por línea,
| el documento origen y las reversiones, dentro del alcance de consulta
| (REG-005).
*/

function operationQueryLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

/**
 * @return list<string>
 */
function listedOperationNumbers(string $query = ''): array
{
    $response = test()->getJson('/api/v1/inventory/operations'.($query !== '' ? '?'.$query : ''))->assertOk();

    return array_column($response->json('data'), 'number');
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = operationQueryLocation($this->central, 'A-01-01');
    $this->b = operationQueryLocation($this->central, 'B-01-01');
    $this->n = operationQueryLocation($this->north, 'N-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->nut = Product::factory()->create(['sku' => 'TUE-M8']);
    $this->admin = userWithAccess(Role::Administrator);

    $this->load = app(LoadInitialStock::class)($this->central->id, [
        new AdjustmentItem($this->bolt->id, $this->a->id, 10),
        new AdjustmentItem($this->nut->id, $this->a->id, 8),
    ], $this->admin->id);
    $this->transfer = app(TransferStock::class)($this->central->id, [
        new TransferItem($this->bolt->id, $this->a->id, $this->b->id, 6),
        new TransferItem($this->nut->id, $this->a->id, $this->b->id, 4),
    ], $this->admin->id);
    $this->northLoad = app(LoadInitialStock::class)($this->north->id, [new AdjustmentItem($this->bolt->id, $this->n->id, 3)], $this->admin->id);

    $this->actingAs(userWithAccess(null, [$this->central]));
});

describe('list', function () {
    it('lists the operations of the visible warehouses without lines, newest first', function () {
        $this->getJson('/api/v1/inventory/operations')
            ->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.number', $this->transfer->formattedNumber())
            ->assertJsonPath('data.0.type', 'transfer')
            ->assertJsonPath('data.0.warehouse_id', $this->central->id)
            ->assertJsonMissingPath('data.0.movements')
            ->assertJsonPath('data.1.number', $this->load->formattedNumber());
    });

    it('filters by warehouse, type, number, user and reversed operation', function () {
        $reversal = app(ReverseOperation::class)($this->transfer, [new ReversalItem(10, 2)], 'Error de conteo', $this->admin->id);
        $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));

        $number = http_build_query(['filter' => ['number' => [['option' => 'EQ', 'low' => (string) $this->load->number]]]]);

        expect(listedOperationNumbers("filter[warehouse_id][]={$this->north->id}"))->toBe([$this->northLoad->formattedNumber()])
            ->and(listedOperationNumbers('filter[type][]=transfer&filter[type][]=reversal'))->toBe([$reversal->formattedNumber(), $this->transfer->formattedNumber()])
            ->and(listedOperationNumbers($number))->toBe([$this->load->formattedNumber()])
            ->and(listedOperationNumbers("filter[performed_by][]={$this->admin->id}&sort=number"))->toBe([
                $this->load->formattedNumber(), $this->transfer->formattedNumber(), $this->northLoad->formattedNumber(), $reversal->formattedNumber(),
            ])
            ->and(listedOperationNumbers("filter[reverses_operation_id]={$this->transfer->id}"))->toBe([$reversal->formattedNumber()]);
    });

    it('filters by the day of the operation', function () {
        // El libro es de solo inserción: la fecha se mueve como lo haría el
        // reloj, con el trigger desactivado solo en esta prueba.
        DB::statement('ALTER TABLE inventory_operations DISABLE TRIGGER inventory_operations_prevent_mutation');
        DB::table('inventory_operations')->where('id', $this->load->id)->update(['performed_at' => '2026-11-10 12:00:00+00']);
        DB::table('inventory_operations')->where('id', $this->transfer->id)->update(['performed_at' => '2026-11-11 02:00:00+00']);
        DB::statement('ALTER TABLE inventory_operations ENABLE TRIGGER inventory_operations_prevent_mutation');

        $day = http_build_query(['filter' => ['performed_at' => [['option' => 'EQ', 'low' => '2026-11-10']]]]);

        expect(listedOperationNumbers($day))->toBe([$this->load->formattedNumber()])
            ->and(listedOperationNumbers($day.'&timezone=America/Argentina/Buenos_Aires'))->toBe([$this->transfer->formattedNumber(), $this->load->formattedNumber()]);
    });

    it('rejects an unknown operation type', function () {
        $this->getJson('/api/v1/inventory/operations?filter[type][]=gift')
            ->assertStatus(422)
            ->assertJsonValidationErrors(['filter.type.0'], 'errors');
    });
});

describe('show', function () {
    it('shows each line with its original, reversed and net quantity and the reversals', function () {
        $first = app(ReverseOperation::class)($this->transfer, [new ReversalItem(10, 2)], 'Error de conteo', $this->admin->id);
        $second = app(ReverseOperation::class)($this->transfer, [new ReversalItem(20)], 'Error de conteo', $this->admin->id);

        $response = $this->getJson("/api/v1/inventory/operations/{$this->transfer->id}")
            ->assertOk()
            ->assertJsonPath('data.number', $this->transfer->formattedNumber())
            ->assertJsonPath('data.reversible_from_ledger', true)
            ->assertJsonPath('data.reverses_operation_number', null)
            ->assertJsonPath('data.reversals.0.number', $first->formattedNumber())
            ->assertJsonPath('data.reversals.1.number', $second->formattedNumber())
            ->assertJsonPath('data.reversals.0.performed_by_username', $this->admin->username)
            ->assertJsonPath('data.warehouse_code', 'CENTRAL')
            ->assertJsonPath('data.performed_by_username', $this->admin->username)
            ->assertJsonPath('data.movements.0.product_name', $this->bolt->name)
            ->assertJsonPath('data.movements.0.movement_name', 'Transferencia, salida')
            ->assertJsonPath('data.movements.1.movement_name', 'Transferencia, entrada')
            ->assertJsonCount(4, 'data.movements');

        $lines = array_map(
            fn (array $line): array => [$line['item_number'], $line['location_code'], $line['delta'], $line['quantity_reversed'], $line['quantity_net']],
            $response->json('data.movements'),
        );

        // Salida antes que entrada en cada posición: 6 transferidas y 2
        // revertidas en la primera, 4 y 4 en la segunda.
        expect($lines)->toBe([
            [10, 'A-01-01', -6, 2, 4],
            [10, 'B-01-01', 6, 2, 4],
            [20, 'A-01-01', -4, 4, 0],
            [20, 'B-01-01', 4, 4, 0],
        ]);
    });

    it('shows the operation a reversal reverses, and that a reversal is not reversed from the ledger', function () {
        $reversal = app(ReverseOperation::class)($this->transfer, [new ReversalItem(10, 2)], 'Error de conteo', $this->admin->id);

        $this->getJson("/api/v1/inventory/operations/{$reversal->id}")
            ->assertOk()
            ->assertJsonPath('data.type', 'reversal')
            ->assertJsonPath('data.notes', 'Error de conteo')
            ->assertJsonPath('data.reverses_operation_id', $this->transfer->id)
            ->assertJsonPath('data.reverses_operation_number', $this->transfer->formattedNumber())
            ->assertJsonPath('data.reversible_from_ledger', false)
            ->assertJsonPath('data.reversals', [])
            ->assertJsonPath('data.movements.0.quantity_reversed', 0)
            ->assertJsonPath('data.movements.0.quantity_net', 2);
    });

    it('shows the source document of an adjustment', function () {
        $adjustment = app(AdjustStock::class)($this->central->id, MovementDirection::Out, AdjustmentReason::Damage, [
            new AdjustmentItem($this->nut->id, $this->b->id, 1),
        ], $this->admin->id);
        /** @var InventoryOperation $operation */
        $operation = $adjustment->operations()->firstOrFail();

        $this->getJson("/api/v1/inventory/operations/{$operation->id}")
            ->assertOk()
            ->assertJsonPath('data.reference_type', 'stock_adjustment')
            ->assertJsonPath('data.reference_id', $adjustment->id)
            ->assertJsonPath('data.reference_number', $adjustment->formattedNumber())
            ->assertJsonPath('data.reason_code', 'damage');
    });

    it('answers 404 for an operation outside the query scope and for one that does not exist', function () {
        $this->getJson("/api/v1/inventory/operations/{$this->northLoad->id}")->assertNotFound();
        $this->getJson('/api/v1/inventory/operations/999999999')->assertNotFound();

        $this->actingAs(userWithAccess(null)->givePermissionTo(Permission::WarehousesViewAll->value));
        $this->getJson("/api/v1/inventory/operations/{$this->northLoad->id}")->assertOk();
    });
});
