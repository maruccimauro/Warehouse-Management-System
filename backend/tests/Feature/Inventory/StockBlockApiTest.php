<?php

use App\Modules\Catalog\Enums\ProductStatus;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\ReserveStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Models\StockMovement;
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
| Bloqueo y liberación de stock (E3.08, E3.20, REG-026): POST /inventory/blocks
| con una o varias posiciones, todo o nada, y /inventory/blocks/{id}/release. Un bloqueo inmoviliza una cantidad del
| disponible sin moverla; se libera en una o varias veces hasta agotarlo.
*/

function blockLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function blockStockRow(Product $product, Location $location): Stock
{
    return Stock::query()->where('product_id', $product->id)->where('location_id', $location->id)->firstOrFail();
}

/**
 * Bloqueo de una posición; $extra completa o reemplaza los campos de la posición.
 *
 * @param  array<string, mixed>  $extra
 */
function blockPost(int $quantity, array $extra = [], ?string $key = null): TestResponse
{
    return blockPostItems([blockItem($quantity, $extra)], $key);
}

/**
 * @param  array<string, mixed>  $extra
 * @return array<string, mixed>
 */
function blockItem(int $quantity, array $extra = []): array
{
    $test = test();

    return ['product_id' => $test->bolt->id, 'location_id' => $test->a->id, 'quantity' => $quantity, 'reason_code' => 'quarantine', ...$extra];
}

/**
 * @param  list<array<string, mixed>>  $items
 */
function blockPostItems(array $items, ?string $key = null): TestResponse
{
    return test()->postJson('/api/v1/inventory/blocks', [
        'warehouse_id' => test()->warehouse->id,
        'items' => $items,
    ], [Idempotency::HEADER => $key ?? (string) Str::uuid()]);
}

/**
 * @param  array<string, mixed>  $body
 */
function blockRelease(int $blockId, array $body = [], ?string $key = null): TestResponse
{
    return test()->postJson("/api/v1/inventory/blocks/{$blockId}/release", $body, [Idempotency::HEADER => $key ?? (string) Str::uuid()]);
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->warehouse = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->a = blockLocation($this->warehouse, 'A-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->user = userWithAccess(Role::Supervisor, [$this->warehouse]);
    $this->actingAs($this->user);

    app(LoadInitialStock::class)($this->warehouse->id, [new AdjustmentItem($this->bolt->id, $this->a->id, 10)], $this->user->id);
});

describe('block', function () {
    it('blocks a quantity of the available stock without moving it (201)', function () {
        $movements = StockMovement::query()->count();

        $response = blockPost(4, ['reason_code' => 'damage_review', 'notes' => '  Cajas golpeadas  ']);

        $response->assertCreated()
            ->assertJsonPath('data.0.sku', 'TOR-M8')
            ->assertJsonPath('data.0.location_code', 'A-01-01')
            ->assertJsonPath('data.0.warehouse_id', $this->warehouse->id)
            ->assertJsonPath('data.0.quantity', 4)
            ->assertJsonPath('data.0.quantity_released', 0)
            ->assertJsonPath('data.0.quantity_remaining', 4)
            ->assertJsonPath('data.0.reason_code', 'damage_review')
            ->assertJsonPath('data.0.notes', 'Cajas golpeadas')
            ->assertJsonPath('data.0.status', 'active')
            ->assertJsonPath('data.0.created_by', $this->user->id)
            ->assertJsonPath('data.0.released_at', null);

        $stock = blockStockRow($this->bolt, $this->a);

        expect($stock->quantity_on_hand)->toBe(10)
            ->and($stock->quantity_blocked)->toBe(4)
            ->and($stock->quantity_available)->toBe(6)
            ->and(StockMovement::query()->count())->toBe($movements)
            ->and(DB::table('audit_logs')->where('action', 'stock_block.created')->where('auditable_id', $response->json('data.0.id'))->exists())->toBeTrue();
    });

    it('keeps blocked stock out of a withdrawal and a reservation (INV-001)', function () {
        blockPost(8)->assertCreated();

        $withdraw = fn (int $quantity) => app(AdjustStock::class)($this->warehouse->id, MovementDirection::Out, AdjustmentReason::Loss, [
            new AdjustmentItem($this->bolt->id, $this->a->id, $quantity),
        ], $this->user->id);
        $reserve = fn (int $quantity) => app(ReserveStock::class)($this->warehouse->id, [
            new ReservationLine($this->bolt->id, $this->a->id, $quantity, ReservationReference::CustomerOrderItem, 1),
        ], $this->user->id);

        expect(fn () => $withdraw(3))->toThrow(InsufficientStock::class)
            ->and(fn () => $reserve(3))->toThrow(InsufficientStock::class);

        $withdraw(2);

        expect(blockStockRow($this->bolt, $this->a)->quantity_on_hand)->toBe(8)
            ->and(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(8);
    });

    it('takes only from the available stock: reserved stock is not blocked', function () {
        app(ReserveStock::class)($this->warehouse->id, [
            new ReservationLine($this->bolt->id, $this->a->id, 6, ReservationReference::CustomerOrderItem, 1),
        ], $this->user->id);

        blockPost(5)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'RESERVED_STOCK_NOT_AVAILABLE')
            ->assertJsonPath('context.quantity_available', 4);

        blockPost(11)->assertUnprocessable()->assertJsonPath('code', 'INSUFFICIENT_STOCK');
        blockPost(4)->assertCreated();

        expect(blockStockRow($this->bolt, $this->a)->quantity_available)->toBe(0);
    });

    it('rejects a stock row that does not exist', function () {
        $empty = blockLocation($this->warehouse, 'B-01-01');

        blockPost(1, ['location_id' => $empty->id])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INSUFFICIENT_STOCK');

        expect(Stock::query()->where('location_id', $empty->id)->exists())->toBeFalse();
    });

    it('blocks stock in a blocked location and of a blocked item, as it moves nothing', function () {
        $this->a->forceFill(['status' => LocationStatus::Blocked, 'status_reason' => 'Rack dañado'])->save();
        $this->bolt->forceFill(['status' => ProductStatus::Blocked])->save();

        blockPost(2)->assertCreated();
    });

    it('rejects an inactive warehouse (REG-015)', function () {
        $this->warehouse->forceFill(['is_active' => false])->save();

        blockPost(1)->assertUnprocessable()->assertJsonPath('code', 'WAREHOUSE_INACTIVE');
    });

    it('replays the stored response with the same key and blocks once (ADR-007)', function () {
        $key = (string) Str::uuid();

        $first = blockPost(3, key: $key)->assertCreated();
        $second = blockPost(3, key: $key)->assertCreated();

        expect($second->headers->get('Idempotent-Replayed'))->toBe('true')
            ->and($second->json('data.0.id'))->toBe($first->json('data.0.id'))
            ->and(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(3);
    });

    it('rejects a malformed request', function (array $extra, string $field) {
        blockPost(1, $extra)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(["items.0.{$field}"], 'errors');
    })->with([
        'zero quantity' => [['quantity' => 0], 'quantity'],
        'unknown reason' => [['reason_code' => 'damage'], 'reason_code'],
        'reason other without notes' => [['reason_code' => 'other'], 'notes'],
        'reason other with blank notes' => [['reason_code' => 'other', 'notes' => '   '], 'notes'],
        'notes too long' => [['notes' => str_repeat('x', 501)], 'notes'],
        'unknown product' => [['product_id' => 999999], 'product_id'],
    ]);

    it('explains why the notes are required with the reason other', function () {
        blockPost(1, ['reason_code' => 'other'])
            ->assertJsonPath('errors', fn (array $errors): bool => $errors['items.0.notes'][0] === __('inventory.stock_block_notes_required'));

        blockPost(1, ['reason_code' => 'other', 'notes' => 'Reclamo del cliente'])->assertCreated();
    });

    it('blocks several items at once, one block per item in their order, each with its own reason', function () {
        $b = blockLocation($this->warehouse, 'B-01-01');
        app(LoadInitialStock::class)($this->warehouse->id, [new AdjustmentItem($this->bolt->id, $b->id, 5)], $this->user->id);

        $response = blockPostItems([
            blockItem(3),
            blockItem(2, ['location_id' => $b->id, 'reason_code' => 'damage_review', 'notes' => 'Caja aplastada']),
            blockItem(4, ['reason_code' => 'other', 'notes' => 'Reclamo']),
        ])->assertCreated();

        expect($response->json('data.*.location_code'))->toBe(['A-01-01', 'B-01-01', 'A-01-01'])
            ->and($response->json('data.*.reason_code'))->toBe(['quarantine', 'damage_review', 'other'])
            ->and($response->json('data.*.notes'))->toBe([null, 'Caja aplastada', 'Reclamo'])
            ->and(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(7)
            ->and(blockStockRow($this->bolt, $b)->quantity_blocked)->toBe(2)
            ->and(DB::table('audit_logs')->where('action', 'stock_block.created')->count())->toBe(3);
    });

    it('blocks nothing when one item fails, and names the item (all or nothing)', function () {
        $b = blockLocation($this->warehouse, 'B-01-01');
        app(LoadInitialStock::class)($this->warehouse->id, [new AdjustmentItem($this->bolt->id, $b->id, 5)], $this->user->id);

        blockPostItems([blockItem(3), blockItem(6, ['location_id' => $b->id])])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INSUFFICIENT_STOCK')
            ->assertJsonPath('context.item', 20);

        expect(StockBlock::query()->count())->toBe(0)
            ->and(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(0);
    });

    it('counts what earlier items took from the same stock row', function () {
        blockPostItems([blockItem(6), blockItem(5, ['reason_code' => 'damage_review'])])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INSUFFICIENT_STOCK')
            ->assertJsonPath('context.item', 20)
            ->assertJsonPath('context.quantity_available', 4);

        blockPostItems([blockItem(6), blockItem(4, ['reason_code' => 'damage_review'])])->assertCreated();

        expect(blockStockRow($this->bolt, $this->a)->quantity_available)->toBe(0);
    });

    it('rejects an empty list of items', function () {
        blockPostItems([])->assertUnprocessable()->assertJsonValidationErrors(['items'], 'errors');
    });

    it('rejects a location of another warehouse on its field', function () {
        $other = blockLocation(Warehouse::factory()->create(), 'A-01-01');

        blockPost(1, ['location_id' => $other->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['items.0.location_id'], 'errors');
    });
});

describe('release', function () {
    beforeEach(function () {
        $this->block = StockBlock::query()->findOrFail(blockPost(6)->json('data.0.id'));
    });

    it('releases part of a block and then the rest, until it is released', function () {
        blockRelease($this->block->id, ['quantity' => 2])
            ->assertOk()
            ->assertJsonPath('data.quantity_released', 2)
            ->assertJsonPath('data.quantity_remaining', 4)
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.released_at', null);

        expect(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(4);

        $response = blockRelease($this->block->id)
            ->assertOk()
            ->assertJsonPath('data.quantity_released', 6)
            ->assertJsonPath('data.quantity_remaining', 0)
            ->assertJsonPath('data.status', 'released')
            ->assertJsonPath('data.released_by', $this->user->id);

        expect($response->json('data.released_at'))->not->toBeNull()
            ->and(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(0)
            ->and(blockStockRow($this->bolt, $this->a)->quantity_available)->toBe(10)
            ->and(DB::table('audit_logs')->where('action', 'stock_block.released')->where('auditable_id', $this->block->id)->count())->toBe(2);
    });

    it('rejects releasing more than what remains blocked', function () {
        blockRelease($this->block->id, ['quantity' => 4])->assertOk();

        blockRelease($this->block->id, ['quantity' => 3])
            ->assertUnprocessable()
            ->assertJsonPath('code', 'STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING')
            ->assertJsonPath('context.quantity_remaining', 2)
            ->assertJsonPath('context.requested', 3);

        expect(blockStockRow($this->bolt, $this->a)->quantity_blocked)->toBe(2);
    });

    it('rejects releasing a block that is already released (409)', function () {
        blockRelease($this->block->id)->assertOk();

        blockRelease($this->block->id)
            ->assertConflict()
            ->assertJsonPath('code', 'STOCK_BLOCK_NOT_ACTIVE')
            ->assertJsonPath('context.status', 'released');
    });

    it('releases in a location that is no longer active', function () {
        $this->a->forceFill(['status' => LocationStatus::Counting, 'status_reason' => 'Conteo'])->save();

        blockRelease($this->block->id)->assertOk();
    });

    it('rejects a quantity that is not a positive integer', function (mixed $quantity) {
        blockRelease($this->block->id, ['quantity' => $quantity])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['quantity'], 'errors');
    })->with([0, -1, 'dos']);

    it('responds 404 for a block that does not exist', function () {
        blockRelease(999999)->assertNotFound();
    });
});

describe('authorization (REG-005)', function () {
    it('forbids a role without inventory.block', function (Role $role) {
        $this->actingAs(userWithAccess($role, [$this->warehouse]));

        blockPost(1)->assertForbidden()->assertJsonPath('code', 'FORBIDDEN');
    })->with([Role::Operator, Role::OperationsLead, Role::Auditor]);

    it('forbids blocking in a warehouse the supervisor does not operate in', function () {
        $this->actingAs(userWithAccess(Role::Supervisor, [app(CreateWarehouse::class)('NORTE', 'Depósito norte')]));

        blockPost(1)->assertForbidden()->assertJsonPath('code', 'WAREHOUSE_NOT_ASSIGNED');
    });

    it('hides the block of a warehouse outside the scope and forbids one visible without operation', function () {
        $block = StockBlock::query()->findOrFail(blockPost(2)->json('data.0.id'));
        $north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');

        $this->actingAs(userWithAccess(null, [$north]));
        blockRelease($block->id)->assertNotFound();

        $this->actingAs(userWithAccess(Role::Supervisor, [$north]));
        blockRelease($block->id)->assertForbidden()->assertJsonPath('code', 'WAREHOUSE_NOT_ASSIGNED');
    });
});
