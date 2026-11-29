<?php

use App\Modules\Audit\Contracts\AuditLogger;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\ReleaseReservation;
use App\Modules\Inventory\Actions\ReserveStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Enums\ReservationStatus;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\LocationBlocked;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Tests\Support\RecordingAuditLogger;

/*
| ReserveStock y ReleaseReservation (E3.07, INV-005): reservas sobre
| existencias concretas, sin endpoint, que comprometen quantity_reserved sin
| mover stock. La concurrencia real está en tests/Concurrency.
*/

function reservationLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function reservationLoad(Product $product, Location $location, int $quantity): void
{
    app(LoadInitialStock::class)($location->warehouse_id, [new AdjustmentItem($product->id, $location->id, $quantity)], test()->user->id);
}

function reservationLine(Product $product, Location $location, int $quantity, ReservationReference $reference = ReservationReference::CustomerOrderItem, int $referenceId = 1): ReservationLine
{
    return new ReservationLine($product->id, $location->id, $quantity, $reference, $referenceId);
}

/**
 * @param  list<ReservationLine>  $lines
 */
function reservationRejection(array $lines, ?int $warehouseId = null): Throwable
{
    try {
        app(ReserveStock::class)($warehouseId ?? test()->warehouse->id, $lines, test()->user->id);
    } catch (Throwable $exception) {
        return $exception;
    }

    throw new RuntimeException('La reserva no falló.');
}

function reservationStock(Product $product, Location $location): ?Stock
{
    return Stock::query()->where('product_id', $product->id)->where('location_id', $location->id)->first();
}

/**
 * @return list<string>
 */
function reservationAuditActions(): array
{
    return array_values(array_filter(
        array_map(fn (array $record): string => $record['action'], test()->audit->records),
        fn (string $action): bool => str_starts_with($action, 'stock_reservation.'),
    ));
}

beforeEach(function () {
    $this->audit = new RecordingAuditLogger;
    app()->instance(AuditLogger::class, $this->audit);

    $this->user = User::factory()->create();
    $this->warehouse = Warehouse::factory()->create();
    $this->a = reservationLocation($this->warehouse, 'A-01-01');
    $this->b = reservationLocation($this->warehouse, 'B-01-01');
    $this->product = Product::factory()->create();
    reservationLoad($this->product, $this->a, 10);
});

describe('reserve', function () {
    it('commits stock for each document type the schema admits, without moving it', function (ReservationReference $reference) {
        $movements = StockMovement::query()->count();

        $reservation = app(ReserveStock::class)($this->warehouse->id, [reservationLine($this->product, $this->a, 4, $reference, 77)], $this->user->id)->sole();
        $stock = reservationStock($this->product, $this->a);

        expect($reservation->refresh()->reference_type)->toBe($reference)
            ->and($reservation->reference_id)->toBe(77)
            ->and($reservation->quantity)->toBe(4)
            ->and($reservation->status)->toBe(ReservationStatus::Active)
            ->and($reservation->resolved_at)->toBeNull()
            ->and($reservation->created_by)->toBe($this->user->id)
            ->and($stock?->quantity_on_hand)->toBe(10)
            ->and($stock?->quantity_reserved)->toBe(4)
            ->and($stock?->quantity_available)->toBe(6)
            ->and(StockMovement::query()->count())->toBe($movements)
            ->and(reservationAuditActions())->toBe(['stock_reservation.created'])
            ->and(collect($this->audit->records)->firstWhere('action', 'stock_reservation.created'))->toMatchArray([
                'warehouse_id' => $this->warehouse->id,
                'after' => ['stock_id' => $stock?->id, 'reference_type' => $reference->value, 'reference_id' => 77, 'quantity' => 4],
                'operation_id' => null,
            ]);
    })->with(ReservationReference::cases());

    it('reserves several lines together, adding up those on the same stock row', function () {
        reservationLoad($this->product, $this->b, 5);

        $reservations = app(ReserveStock::class)($this->warehouse->id, [
            reservationLine($this->product, $this->a, 3, referenceId: 1),
            reservationLine($this->product, $this->b, 5, referenceId: 2),
            reservationLine($this->product, $this->a, 7, referenceId: 3),
        ], $this->user->id);

        expect($reservations->map(fn (StockReservation $reservation): array => [$reservation->reference_id, $reservation->quantity])->all())->toBe([[1, 3], [2, 5], [3, 7]])
            ->and(reservationStock($this->product, $this->a)?->quantity_reserved)->toBe(10)
            ->and(reservationStock($this->product, $this->b)?->quantity_reserved)->toBe(5);
    });

    it('tells reserved stock apart from missing stock, and reserves nothing when a line fails', function () {
        app(ReserveStock::class)($this->warehouse->id, [reservationLine($this->product, $this->a, 6)], $this->user->id);

        $reserved = reservationRejection([reservationLine($this->product, $this->a, 5)]);
        $missing = reservationRejection([reservationLine($this->product, $this->a, 3), reservationLine($this->product, $this->a, 8)]);

        expect($reserved)->toBeInstanceOf(ReservedStockNotAvailable::class)
            ->and($reserved->context())->toMatchArray(['requested' => 5, 'quantity_on_hand' => 10, 'quantity_reserved' => 6, 'quantity_available' => 4])
            ->and($missing)->toBeInstanceOf(InsufficientStock::class)
            ->and($missing->context())->toMatchArray(['requested' => 11])
            ->and(StockReservation::query()->count())->toBe(1)
            ->and(reservationStock($this->product, $this->a)?->quantity_reserved)->toBe(6);
    });

    it('rejects a stock row that does not exist without creating it', function () {
        $error = reservationRejection([reservationLine($this->product, $this->b, 1)]);

        expect($error)->toBeInstanceOf(InsufficientStock::class)
            ->and($error->context())->toMatchArray(['location_id' => $this->b->id, 'quantity_on_hand' => 0, 'quantity_available' => 0])
            ->and(reservationStock($this->product, $this->b))->toBeNull();
    });

    it('keeps reserved stock out of a free withdrawal (INV-005)', function () {
        app(ReserveStock::class)($this->warehouse->id, [reservationLine($this->product, $this->a, 8)], $this->user->id);

        $withdraw = fn (int $quantity) => app(AdjustStock::class)($this->warehouse->id, MovementDirection::Out, AdjustmentReason::Loss, [
            new AdjustmentItem($this->product->id, $this->a->id, $quantity),
        ], $this->user->id);

        expect(fn () => $withdraw(3))->toThrow(ReservedStockNotAvailable::class);

        $withdraw(2);

        expect(reservationStock($this->product, $this->a)?->quantity_on_hand)->toBe(8);
    });

    it('rejects a location that is not active (INV-009)', function (LocationStatus $status) {
        $this->a->forceFill(['status' => $status, 'status_reason' => 'Revisión'])->save();

        $error = reservationRejection([reservationLine($this->product, $this->a, 1)]);

        expect($error)->toBeInstanceOf(LocationBlocked::class)
            ->and($error->context())->toBe(['location_id' => $this->a->id, 'status' => $status->value]);
    })->with([LocationStatus::Blocked, LocationStatus::Counting]);

    it('rejects a location of another warehouse and an inactive warehouse (REG-015)', function () {
        $other = reservationLocation(Warehouse::factory()->create(), 'Z-01-01');

        expect(reservationRejection([reservationLine($this->product, $other, 1)]))->toBeInstanceOf(ModelNotFoundException::class);

        $this->warehouse->forceFill(['is_active' => false])->save();

        expect(reservationRejection([reservationLine($this->product, $this->a, 1)]))->toBeInstanceOf(WarehouseInactive::class);
    });

    it('rejects a malformed request as a programming error', function (Closure $lines) {
        $error = reservationRejection($lines->call($this));

        expect($error)->toBeInstanceOf(LogicException::class);
    })->with([
        'no lines' => [fn (): array => []],
        'zero quantity' => [fn (): array => [reservationLine($this->product, $this->a, 0)]],
    ]);
});

describe('release', function () {
    beforeEach(function () {
        reservationLoad($this->product, $this->b, 5);
        $this->reservations = app(ReserveStock::class)($this->warehouse->id, [
            reservationLine($this->product, $this->a, 6, referenceId: 1),
            reservationLine($this->product, $this->b, 5, referenceId: 1),
            reservationLine($this->product, $this->a, 2, referenceId: 2),
        ], $this->user->id);
        $this->audit->records = [];
    });

    it('frees whole reservations and returns their quantity to the available stock', function () {
        [$first, $second] = [$this->reservations[0], $this->reservations[1]];

        $released = app(ReleaseReservation::class)([$second->id, $first->id]);

        expect($released->modelKeys())->toBe([$first->id, $second->id])
            ->and($first->refresh()->status)->toBe(ReservationStatus::Released)
            ->and($first->resolved_at)->not->toBeNull()
            ->and($first->quantity_consumed)->toBe(0)
            ->and($this->reservations[2]->refresh()->status)->toBe(ReservationStatus::Active)
            ->and(reservationStock($this->product, $this->a)?->quantity_reserved)->toBe(2)
            ->and(reservationStock($this->product, $this->b)?->quantity_reserved)->toBe(0)
            ->and(reservationStock($this->product, $this->b)?->quantity_on_hand)->toBe(5)
            ->and(reservationAuditActions())->toBe(['stock_reservation.released', 'stock_reservation.released'])
            ->and($this->audit->records[0])->toMatchArray([
                'warehouse_id' => $this->warehouse->id,
                'before' => ['status' => 'active'],
                'after' => ['stock_id' => $first->stock_id, 'reference_type' => 'customer_order_item', 'reference_id' => 1, 'quantity' => 6, 'status' => 'released'],
            ]);
    });

    it('releases in a location that is no longer active', function () {
        $this->a->forceFill(['status' => LocationStatus::Blocked, 'status_reason' => 'Revisión'])->save();

        app(ReleaseReservation::class)([$this->reservations[0]->id]);

        expect(reservationStock($this->product, $this->a)?->quantity_reserved)->toBe(2);
    });

    it('rejects releasing a reservation that is no longer active, and changes nothing', function () {
        $first = $this->reservations[0];
        app(ReleaseReservation::class)([$first->id]);

        expect(fn () => app(ReleaseReservation::class)([$this->reservations[2]->id, $first->id]))->toThrow(LogicException::class, 'no está activa')
            ->and($this->reservations[2]->refresh()->status)->toBe(ReservationStatus::Active)
            ->and(reservationStock($this->product, $this->a)?->quantity_reserved)->toBe(2);
    });

    it('rejects a malformed request as a programming error', function (Closure $ids) {
        app(ReleaseReservation::class)($ids->call($this));
    })->with([
        'no reservations' => [fn (): array => []],
        'repeated reservation' => [fn (): array => [$this->reservations[0]->id, $this->reservations[0]->id]],
    ])->throws(LogicException::class);

    it('rejects reservations of two warehouses in one release', function () {
        $warehouse = Warehouse::factory()->create();
        $location = reservationLocation($warehouse, 'Z-01-01');
        reservationLoad($this->product, $location, 1);
        $foreign = app(ReserveStock::class)($warehouse->id, [reservationLine($this->product, $location, 1)], $this->user->id)->sole();

        app(ReleaseReservation::class)([$this->reservations[0]->id, $foreign->id]);
    })->throws(LogicException::class, 'mismo depósito');

    it('rejects a reservation that does not exist', function () {
        app(ReleaseReservation::class)([$this->reservations[0]->id, 999999]);
    })->throws(ModelNotFoundException::class);
});
