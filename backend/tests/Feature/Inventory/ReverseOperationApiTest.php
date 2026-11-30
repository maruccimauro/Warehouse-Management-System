<?php

use App\Modules\Catalog\Actions\SetProductAdjustmentThresholds;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\ApproveAdjustmentItems;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\TransferStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\TransferItem;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use App\Shared\Http\Idempotency\Idempotency;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;

/*
| Reversión desde el libro (E3.09, REG-012, ADR-013): POST
| /inventory/operations/{id}/reverse, por posición y por cantidad, repetible
| hasta agotar el saldo; sin posiciones revierte el saldo de todas. Las
| operaciones de documentos se revierten desde su documento. La reversión
| concurrente de una misma línea está en tests/Concurrency.
*/

function reversalLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function reversalOnHand(Product $product, Location $location): int
{
    return (int) Stock::query()->where('product_id', $product->id)->where('location_id', $location->id)->value('quantity_on_hand');
}

/**
 * @param  array<string, mixed>  $body
 */
function reversalPost(InventoryOperation $operation, array $body = [], ?string $key = null): TestResponse
{
    return test()->postJson("/api/v1/inventory/operations/{$operation->id}/reverse", [
        'notes' => 'Error de carga',
        ...$body,
    ], [Idempotency::HEADER => $key ?? (string) Str::uuid()]);
}

/**
 * @param  list<array{0: Product, 1: Location, 2: int}>  $items
 */
function reversalLoad(array $items): InventoryOperation
{
    $test = test();

    return app(LoadInitialStock::class)($test->warehouse->id, array_map(
        fn (array $item): AdjustmentItem => new AdjustmentItem($item[0]->id, $item[1]->id, $item[2]),
        $items,
    ), $test->user->id);
}

/**
 * @param  list<array{0: Product, 1: Location, 2: Location, 3: int}>  $items
 */
function reversalTransfer(array $items): InventoryOperation
{
    $test = test();

    return app(TransferStock::class)($test->warehouse->id, array_map(
        fn (array $item): TransferItem => new TransferItem($item[0]->id, $item[1]->id, $item[2]->id, $item[3]),
        $items,
    ), $test->user->id);
}

/**
 * Movimientos de la respuesta como [posición, código, delta, saldo].
 *
 * @return list<array{0: int, 1: int, 2: int, 3: int}>
 */
function reversalLines(TestResponse $response): array
{
    return collect($response->json('data.movements'))->map(fn (array $line): array => [
        $line['item_number'], $line['movement_code'], $line['delta'], $line['balance_after'],
    ])->all();
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->warehouse = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->a = reversalLocation($this->warehouse, 'A-01-01');
    $this->b = reversalLocation($this->warehouse, 'B-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->nut = Product::factory()->create(['sku' => 'TUE-M8']);
    $this->user = userWithAccess(Role::Supervisor, [$this->warehouse]);
    $this->actingAs($this->user);

    reversalLoad([[$this->bolt, $this->a, 100], [$this->nut, $this->a, 100]]);
});

describe('transfers', function () {
    beforeEach(function () {
        $this->moved = reversalTransfer([[$this->bolt, $this->a, $this->b, 10], [$this->nut, $this->a, $this->b, 6]]);
    });

    it('reverses part of one item, its two lines together, and keeps the original as it was (201)', function () {
        $response = reversalPost($this->moved, ['notes' => '  Se movieron 6  ', 'items' => [['item_number' => 10, 'quantity' => 4]]]);

        $response->assertCreated()
            ->assertJsonPath('data.type', 'reversal')
            ->assertJsonPath('data.reverses_operation_id', $this->moved->id)
            ->assertJsonPath('data.notes', 'Se movieron 6')
            ->assertJsonPath('data.performed_by', $this->user->id);

        expect(reversalLines($response))->toBe([[10, 932, -4, 6], [10, 932, 4, 94]])
            ->and(reversalOnHand($this->bolt, $this->a))->toBe(94)
            ->and(reversalOnHand($this->bolt, $this->b))->toBe(6)
            ->and(reversalOnHand($this->nut, $this->b))->toBe(6)
            ->and($this->moved->refresh()->type)->toBe(OperationType::Transfer)
            ->and(DB::table('audit_logs')->where('action', 'inventory_operation.created')->where('operation_id', $response->json('data.id'))->exists())->toBeTrue();
    });

    it('repeats a partial reversal until the balance is used up', function () {
        reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 4]]])->assertCreated();
        reversalPost($this->moved, ['items' => [['item_number' => 10]]])
            ->assertCreated()
            ->assertJsonPath('data.movements.0.delta', -6);

        reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 1]]])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'REVERSAL_EXCEEDS_REMAINING')
            ->assertJsonPath('context.item', 10)
            ->assertJsonPath('context.quantity_remaining', 0)
            ->assertJsonPath('context.requested', 1);

        expect(reversalOnHand($this->bolt, $this->a))->toBe(100)
            ->and(reversalOnHand($this->bolt, $this->b))->toBe(0);
    });

    it('rejects a quantity above the balance of the item without reversing anything', function () {
        reversalPost($this->moved, ['items' => [['item_number' => 20, 'quantity' => 2], ['item_number' => 10, 'quantity' => 11]]])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'REVERSAL_EXCEEDS_REMAINING')
            ->assertJsonPath('context.item', 10)
            ->assertJsonPath('context.quantity_remaining', 10);

        expect(reversalOnHand($this->nut, $this->b))->toBe(6);
    });

    it('reverses the balance of every item when no item is given', function () {
        reversalPost($this->moved, ['items' => [['item_number' => 20, 'quantity' => 5]]])->assertCreated();

        $response = reversalPost($this->moved)->assertCreated();

        expect(reversalLines($response))->toBe([[10, 932, -10, 0], [10, 932, 10, 100], [20, 932, -1, 0], [20, 932, 1, 100]]);

        reversalPost($this->moved)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'REVERSAL_EXCEEDS_REMAINING');
    });

    it('rejects a reversal that would leave negative stock or take reserved stock (INV-001)', function () {
        app(AdjustStock::class)($this->warehouse->id, MovementDirection::Out, AdjustmentReason::Loss, [new AdjustmentItem($this->bolt->id, $this->b->id, 8)], $this->user->id);

        reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 3]]])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INSUFFICIENT_STOCK');

        reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 2]]])->assertCreated();
    });

    it('rejects a reversal onto a location that is not active (INV-009)', function () {
        $this->a->forceFill(['status' => LocationStatus::Blocked, 'status_reason' => 'Rack dañado'])->save();

        reversalPost($this->moved)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'LOCATION_BLOCKED');
    });

    it('replays the stored response with the same key and reverses once (ADR-007)', function () {
        $key = (string) Str::uuid();

        $first = reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 3]]], $key)->assertCreated();
        $second = reversalPost($this->moved, ['items' => [['item_number' => 10, 'quantity' => 3]]], $key)->assertCreated();

        expect($second->headers->get('Idempotent-Replayed'))->toBe('true')
            ->and($second->json('data.id'))->toBe($first->json('data.id'))
            ->and(reversalOnHand($this->bolt, $this->b))->toBe(7);
    });
});

describe('adjustments and initial loads', function () {
    it('reverses each adjustment with the reversal code of its movement', function (MovementDirection $direction, AdjustmentReason $reason, int $code, int $onHand) {
        $adjustment = app(AdjustStock::class)($this->warehouse->id, $direction, $reason, [new AdjustmentItem($this->bolt->id, $this->a->id, 5)], $this->user->id);
        /** @var InventoryOperation $operation */
        $operation = $adjustment->operations()->sole();

        $response = reversalPost($operation, ['items' => [['item_number' => 10, 'quantity' => 2]]])->assertCreated();

        expect($response->json('data.movements.0.movement_code'))->toBe($code)
            ->and(reversalOnHand($this->bolt, $this->a))->toBe($onHand);
    })->with([
        'found 712' => [MovementDirection::In, AdjustmentReason::Found, 711, 103],
        'loss 711' => [MovementDirection::Out, AdjustmentReason::Loss, 712, 97],
        'damage 551' => [MovementDirection::Out, AdjustmentReason::Damage, 552, 97],
    ]);

    it('reverses an initial load with 562', function () {
        $loaded = reversalLoad([[$this->bolt, $this->b, 8]]);

        reversalPost($loaded)
            ->assertCreated()
            ->assertJsonPath('data.movements.0.movement_code', 562)
            ->assertJsonPath('data.movements.0.delta', -8);

        expect(reversalOnHand($this->bolt, $this->b))->toBe(0);
    });

    it('reverses an adjustment approved over the threshold, as the approval has no quantities of its own', function () {
        app(SetProductAdjustmentThresholds::class)($this->bolt, $this->warehouse, null, 3);
        $adjustment = app(AdjustStock::class)($this->warehouse->id, MovementDirection::Out, AdjustmentReason::Loss, [new AdjustmentItem($this->bolt->id, $this->a->id, 10)], userWithAccess(Role::Operator, [$this->warehouse])->id);
        app(ApproveAdjustmentItems::class)($adjustment, [10], $this->user->id);
        /** @var InventoryOperation $operation */
        $operation = StockAdjustment::query()->findOrFail($adjustment->id)->operations()->sole();

        reversalPost($operation)->assertCreated();

        expect(reversalOnHand($this->bolt, $this->a))->toBe(100);
    });
});

describe('operations that are not reversed from the ledger', function () {
    it('rejects a reversal of a reversal (409)', function () {
        $moved = reversalTransfer([[$this->bolt, $this->a, $this->b, 5]]);
        $reversal = InventoryOperation::query()->findOrFail(reversalPost($moved)->json('data.id'));

        reversalPost($reversal)
            ->assertConflict()
            ->assertJsonPath('code', 'OPERATION_NOT_REVERSIBLE')
            ->assertJsonPath('context.type', 'reversal');
    });

    it('rejects the operation of a document, which is reversed from the document (409)', function () {
        $receipt = DB::transaction(fn (): InventoryOperation => app(StockLedger::class)->apply(new OperationDraft(
            OperationType::Receipt,
            $this->warehouse->id,
            $this->user->id,
            [new MovementLine($this->bolt->id, $this->a->id, 101, 5)],
            referenceType: 'goods_receipt',
            referenceId: 1,
        )));

        reversalPost($receipt)
            ->assertConflict()
            ->assertJsonPath('code', 'OPERATION_NOT_REVERSIBLE')
            ->assertJsonPath('context.type', 'receipt');
    });
});

describe('validation', function () {
    beforeEach(function () {
        $this->moved = reversalTransfer([[$this->bolt, $this->a, $this->b, 10]]);
    });

    it('rejects a malformed request', function (array $body, string $field) {
        reversalPost($this->moved, $body)
            ->assertUnprocessable()
            ->assertJsonValidationErrors([$field], 'errors');
    })->with([
        'no reason' => [['notes' => null], 'notes'],
        'blank reason' => [['notes' => '   '], 'notes'],
        'reason too long' => [['notes' => str_repeat('x', 501)], 'notes'],
        'empty items' => [['items' => []], 'items'],
        'item not in the operation' => [['items' => [['item_number' => 20]]], 'items.0.item_number'],
        'repeated item' => [['items' => [['item_number' => 10, 'quantity' => 1], ['item_number' => 10, 'quantity' => 1]]], 'items.1.item_number'],
        'zero quantity' => [['items' => [['item_number' => 10, 'quantity' => 0]]], 'items.0.quantity'],
        'unknown item field' => [['items' => [['item_number' => 10, 'location_id' => 1]]], 'items.0'],
    ]);

    it('responds 404 for an operation that does not exist', function () {
        $this->postJson('/api/v1/inventory/operations/999999/reverse', ['notes' => 'x'], [Idempotency::HEADER => (string) Str::uuid()])
            ->assertNotFound();
    });
});

describe('authorization (REG-005)', function () {
    beforeEach(function () {
        $this->moved = reversalTransfer([[$this->bolt, $this->a, $this->b, 10]]);
    });

    it('forbids a role without inventory.reverse', function (Role $role) {
        $this->actingAs(userWithAccess($role, [$this->warehouse]));

        reversalPost($this->moved)->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
    })->with([Role::Operator, Role::Auditor]);

    it('hides an operation outside the scope and forbids one visible without operation', function () {
        $north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');

        $this->actingAs(userWithAccess(null, [$north]));
        reversalPost($this->moved)->assertNotFound();

        $this->actingAs(userWithAccess(Role::Supervisor, [$north]));
        reversalPost($this->moved)->assertForbidden()->assertJsonPath('code', 'WAREHOUSE_NOT_ASSIGNED');
    });
});
