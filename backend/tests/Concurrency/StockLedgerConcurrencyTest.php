<?php

use App\Modules\Catalog\Actions\SetProductAdjustmentThresholds;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Enums\StockAdjustmentItemStatus;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Enums\StockBlockStatus;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;
use Tests\Support\Concurrency\ConcurrentRun;

/*
| StockLedger bajo concurrencia real (E3.14): procesos en paralelo con su
| propia conexión, que arrancan juntos por la barrera de ConcurrentRun. Grupo
| concurrency, fuera de la suite por defecto: composer test:concurrency.
*/

function concurrentLocation(Warehouse $warehouse, string $code, ?int $maxUnits = null): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code, 'max_units' => $maxUnits]);
}

/**
 * Carga inicial confirmada, visible para los procesos hijos.
 */
function concurrentLoad(int $userId, Product $product, Location $location, int $quantity): InventoryOperation
{
    return DB::transaction(fn (): InventoryOperation => app(StockLedger::class)->apply(new OperationDraft(
        OperationType::AdjustmentIn,
        $location->warehouse_id,
        $userId,
        [new MovementLine($product->id, $location->id, 561, $quantity)],
        reasonCode: AdjustmentReason::InitialLoad,
    )));
}

function concurrentOnHand(Product $product, Location $location): int
{
    return (int) Stock::query()->where('product_id', $product->id)->where('location_id', $location->id)->value('quantity_on_hand');
}

/**
 * Cuántos procesos terminaron con cada resultado: ok, o el código del rechazo.
 *
 * @param  list<array<string, mixed>>  $results
 * @return array<string, int>
 */
function concurrentOutcomes(array $results): array
{
    $outcomes = [];

    foreach ($results as $result) {
        $key = $result['status'] === 'rejected' ? (string) $result['code'] : (string) $result['status'];
        $outcomes[$key] = ($outcomes[$key] ?? 0) + 1;

        if ($result['status'] === 'error') {
            throw new RuntimeException('Un proceso falló: '.json_encode($result));
        }
    }

    ksort($outcomes);

    return $outcomes;
}

/**
 * El libro cuadra: el físico de cada fila es la suma de sus movimientos (INV-002).
 */
function concurrentLedgerBalances(): bool
{
    return Stock::query()->get()->every(
        fn (Stock $stock): bool => $stock->quantity_on_hand === (int) StockMovement::query()->where('stock_id', $stock->id)->sum('delta'),
    );
}

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->warehouse = Warehouse::factory()->create();
    $this->a = concurrentLocation($this->warehouse, 'A-01-01');
    $this->b = concurrentLocation($this->warehouse, 'B-01-01');
    $this->product = Product::factory()->create();
    $this->base = ['user' => $this->user->id, 'warehouse' => $this->warehouse->id, 'product' => $this->product->id];
});

it('lets exactly as many withdrawals as the stock covers (INV-001)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 100);

    $results = ConcurrentRun::scenario('withdraw', array_fill(0, 50, [...$this->base, 'location' => $this->a->id, 'quantity' => 10]));

    expect(concurrentOutcomes($results))->toBe(['INSUFFICIENT_STOCK' => 40, 'ok' => 10])
        ->and(concurrentOnHand($this->product, $this->a))->toBe(0)
        ->and(InventoryOperation::query()->where('type', OperationType::AdjustmentOut)->count())->toBe(10)
        ->and(concurrentLedgerBalances())->toBeTrue();
});

it('never reserves more than the available stock for simultaneous orders (INV-005)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 10);
    $payloads = [];

    for ($i = 1; $i <= 10; $i++) {
        $payloads[] = [...$this->base, 'location' => $this->a->id, 'quantity' => 3, 'reference' => $i];
    }

    $results = ConcurrentRun::scenario('reserve', $payloads);
    $stock = Stock::query()->where('location_id', $this->a->id)->sole();

    expect(concurrentOutcomes($results))->toBe(['RESERVED_STOCK_NOT_AVAILABLE' => 7, 'ok' => 3])
        ->and($stock->quantity_reserved)->toBe(9)
        ->and((int) StockReservation::query()->where('stock_id', $stock->id)->sum('quantity'))->toBe(9);
});

it('lets reservations and free withdrawals of the same stock take no more than it has together (INV-005)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 10);
    $payloads = [];

    for ($i = 1; $i <= 12; $i++) {
        $payloads[] = [...$this->base, 'location' => $this->a->id, 'quantity' => 2, 'reference' => $i, 'withdraw' => $i % 2];
    }

    $results = ConcurrentRun::scenario('reserve-or-withdraw', $payloads);
    $stock = Stock::query()->where('location_id', $this->a->id)->sole();
    $outcomes = concurrentOutcomes($results);

    expect($outcomes['ok'] ?? 0)->toBe(5)
        ->and(array_sum($outcomes))->toBe(12)
        ->and($stock->quantity_reserved + (10 - $stock->quantity_on_hand))->toBe(10)
        ->and($stock->quantity_available)->toBe(0)
        ->and($stock->quantity_reserved)->toBe((int) StockReservation::query()->where('stock_id', $stock->id)->sum('quantity'))
        ->and(concurrentLedgerBalances())->toBeTrue();
});

it('never blocks more than the available stock for simultaneous blocks (INV-001, REG-026)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 10);

    $results = ConcurrentRun::scenario('block', array_fill(0, 10, [...$this->base, 'location' => $this->a->id, 'quantity' => 3]));
    $stock = Stock::query()->where('location_id', $this->a->id)->sole();

    expect(concurrentOutcomes($results))->toBe(['INSUFFICIENT_STOCK' => 7, 'ok' => 3])
        ->and($stock->quantity_blocked)->toBe(9)
        ->and((int) StockBlock::query()->where('stock_id', $stock->id)->sum('quantity'))->toBe(9);
});

it('runs crossed blocks of several items without unresolved deadlocks (ADR-003)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 100);
    concurrentLoad($this->user->id, $this->product, $this->b, 100);

    $payloads = [];

    for ($i = 0; $i < 10; $i++) {
        $payloads[] = [...$this->base, 'locations' => $i % 2 === 0 ? [$this->a->id, $this->b->id] : [$this->b->id, $this->a->id], 'quantity' => 5];
    }

    $results = ConcurrentRun::scenario('block', $payloads);

    expect(concurrentOutcomes($results))->toBe(['ok' => 10])
        ->and(Stock::query()->where('location_id', $this->a->id)->sole()->quantity_blocked)->toBe(50)
        ->and(Stock::query()->where('location_id', $this->b->id)->sole()->quantity_blocked)->toBe(50);
});

it('lets simultaneous partial releases of one block add up to its quantity at most (REG-026)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 10);
    $block = DB::transaction(fn (): StockBlock => app(BlockStock::class)($this->warehouse->id, [new BlockItem($this->product->id, $this->a->id, 6, StockBlockReason::Quarantine)], $this->user->id)[0]);

    $results = ConcurrentRun::scenario('release-block', array_fill(0, 5, ['user' => $this->user->id, 'block' => $block->id, 'quantity' => 2]));

    expect(concurrentOutcomes($results))->toBe(['STOCK_BLOCK_NOT_ACTIVE' => 2, 'ok' => 3])
        ->and($block->refresh()->status)->toBe(StockBlockStatus::Released)
        ->and($block->quantity_released)->toBe(6)
        ->and(Stock::query()->where('location_id', $this->a->id)->sole()->quantity_blocked)->toBe(0);
});

it('runs crossed transfers without unresolved deadlocks and keeps the totals (INV-004)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 100);
    concurrentLoad($this->user->id, $this->product, $this->b, 100);

    $payloads = [];

    for ($i = 0; $i < 20; $i++) {
        [$from, $to] = $i % 2 === 0 ? [$this->a, $this->b] : [$this->b, $this->a];
        $payloads[] = [...$this->base, 'from' => $from->id, 'to' => $to->id, 'quantity' => 5];
    }

    $results = ConcurrentRun::scenario('transfer', $payloads);

    expect(concurrentOutcomes($results))->toBe(['ok' => 20])
        ->and(concurrentOnHand($this->product, $this->a))->toBe(100)
        ->and(concurrentOnHand($this->product, $this->b))->toBe(100)
        ->and(concurrentLedgerBalances())->toBeTrue();
});

it('does not let simultaneous entries exceed max_units together (REG-010)', function () {
    $small = concurrentLocation($this->warehouse, 'C-01-01', maxUnits: 10);

    $results = ConcurrentRun::scenario('enter', array_fill(0, 10, [...$this->base, 'location' => $small->id, 'quantity' => 3]));

    expect(concurrentOutcomes($results))->toBe(['LOCATION_CAPACITY_EXCEEDED' => 7, 'ok' => 3])
        ->and(concurrentOnHand($this->product, $small))->toBe(9);
});

it('lets simultaneous reversals of one line add up to its quantity at most (INV-007, REG-012)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 10);
    // Stock de sobra en el destino: el límite lo pone el saldo revertible, no el disponible.
    concurrentLoad($this->user->id, $this->product, $this->b, 100);
    $moved = DB::transaction(fn (): InventoryOperation => app(StockLedger::class)->apply(new OperationDraft(
        OperationType::Transfer,
        $this->warehouse->id,
        $this->user->id,
        [
            new MovementLine($this->product->id, $this->a->id, 931, -10, itemNumber: 1),
            new MovementLine($this->product->id, $this->b->id, 931, 10, itemNumber: 1),
        ],
    )));

    $results = ConcurrentRun::scenario('reverse', array_fill(0, 5, [...$this->base, 'operation' => $moved->id, 'quantity' => 4]));

    expect(concurrentOutcomes($results))->toBe(['REVERSAL_EXCEEDS_REMAINING' => 3, 'ok' => 2])
        ->and(concurrentOnHand($this->product, $this->a))->toBe(8)
        ->and(concurrentOnHand($this->product, $this->b))->toBe(102)
        ->and(concurrentLedgerBalances())->toBeTrue();
});

it('lets only one of several simultaneous decisions on the same adjustment item win (REG-024, E3.23)', function () {
    concurrentLoad($this->user->id, $this->product, $this->a, 100);
    app(SetProductAdjustmentThresholds::class)($this->product, $this->warehouse, null, 10);
    $adjustment = DB::transaction(fn (): StockAdjustment => app(AdjustStock::class)(
        $this->warehouse->id,
        MovementDirection::Out,
        AdjustmentReason::Loss,
        [new AdjustmentItem($this->product->id, $this->a->id, 30)],
        $this->user->id,
    ));
    $approver = User::factory()->create();
    $payloads = [];

    for ($i = 0; $i < 6; $i++) {
        $payloads[] = ['user' => $approver->id, 'adjustment' => $adjustment->id, 'item' => 10, 'decision' => $i % 3 === 0 ? 'reject' : 'approve'];
    }

    $results = ConcurrentRun::scenario('decide-adjustment', $payloads);
    $item = $adjustment->items()->sole();
    $approved = $item->status === StockAdjustmentItemStatus::Approved;

    expect(concurrentOutcomes($results))->toBe(['ADJUSTMENT_ITEM_NOT_PENDING' => 5, 'ok' => 1])
        ->and($item->status)->toBeIn([StockAdjustmentItemStatus::Approved, StockAdjustmentItemStatus::Rejected])
        ->and(concurrentOnHand($this->product, $this->a))->toBe($approved ? 70 : 100)
        ->and(InventoryOperation::query()->where('reference_type', StockAdjustment::REFERENCE_TYPE)->count())->toBe($approved ? 1 : 0)
        ->and(concurrentLedgerBalances())->toBeTrue();
});
