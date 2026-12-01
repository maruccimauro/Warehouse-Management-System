<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Data\LineReversal;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Exceptions\ReversalExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Services\OperationReversal;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;

/*
| OperationReversal (A10, ADR-013): el núcleo de reversión que comparten la
| reversión desde el libro y las de documentos. Las reglas de la reversión
| desde el libro se prueban por la API en ReverseOperationApiTest; acá, la
| forma no pareada que llega con los documentos (un guardado sale una vez del
| origen y entra en varios destinos) y la selección por posición.
*/

function reversalCoreLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function reversalCorePost(OperationDraft $draft): InventoryOperation
{
    return DB::transaction(fn (): InventoryOperation => app(StockLedger::class)->apply($draft));
}

function reversalCoreOnHand(Product $product, Location $location): int
{
    return (int) Stock::query()->where('product_id', $product->id)->where('location_id', $location->id)->value('quantity_on_hand');
}

/**
 * @param  list<MovementLine>  $lines
 */
function reversalCoreDraft(OperationType $type, array $lines, ?AdjustmentReason $reason = null): OperationDraft
{
    // El guardado referencia su solicitud (inventory_operations_type_reference_check).
    $isPutaway = $type === OperationType::Putaway;

    return new OperationDraft(
        type: $type,
        warehouseId: test()->warehouse->id,
        performedBy: test()->user->id,
        lines: $lines,
        reasonCode: $reason,
        referenceType: $isPutaway ? 'putaway_task' : null,
        referenceId: $isPutaway ? 1 : null,
    );
}

/**
 * Línea de la operación por posición, con lo revertido cargado.
 */
function reversalCoreLine(InventoryOperation $operation, int $itemNumber): StockMovement
{
    return app(OperationReversal::class)->movements($operation)->firstWhere('item_number', $itemNumber);
}

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->warehouse = Warehouse::factory()->create();
    $this->origin = reversalCoreLocation($this->warehouse, 'R-01-01');
    $this->a = reversalCoreLocation($this->warehouse, 'A-01-01');
    $this->b = reversalCoreLocation($this->warehouse, 'B-01-01');
    $this->product = Product::factory()->create();
    $this->service = app(OperationReversal::class);

    reversalCorePost(reversalCoreDraft(OperationType::AdjustmentIn, [
        new MovementLine($this->product->id, $this->origin->id, 561, 10),
    ], AdjustmentReason::InitialLoad));
});

describe('unpaired shape', function () {
    beforeEach(function () {
        // Guardado: una salida del origen por la suma y una entrada por destino.
        $this->putaway = reversalCorePost(reversalCoreDraft(OperationType::Putaway, [
            new MovementLine($this->product->id, $this->origin->id, 911, -10, itemNumber: 10),
            new MovementLine($this->product->id, $this->a->id, 911, 4, itemNumber: 20),
            new MovementLine($this->product->id, $this->b->id, 911, 6, itemNumber: 30),
        ]));
    });

    it('reverses one destination and a single origin line for its quantity', function () {
        $draft = $this->service->draft($this->putaway, [
            new LineReversal(reversalCoreLine($this->putaway, 30), 6),
            new LineReversal(reversalCoreLine($this->putaway, 10), 6),
        ], 'Destino equivocado', $this->user->id);

        $reversal = reversalCorePost($draft);

        expect($reversal->type)->toBe(OperationType::Reversal)
            ->and($reversal->reverses_operation_id)->toBe($this->putaway->id)
            ->and($reversal->movements->map(fn (StockMovement $line): array => [$line->item_number, $line->movement_code, $line->delta])->sortBy(0)->values()->all())
            ->toBe([[10, 912, 6], [30, 912, -6]])
            ->and(reversalCoreOnHand($this->product, $this->origin))->toBe(6)
            ->and(reversalCoreOnHand($this->product, $this->a))->toBe(4)
            ->and(reversalCoreOnHand($this->product, $this->b))->toBe(0)
            ->and(OperationReversal::remaining(reversalCoreLine($this->putaway, 10)))->toBe(4)
            ->and(OperationReversal::remaining(reversalCoreLine($this->putaway, 20)))->toBe(4)
            ->and(OperationReversal::remaining(reversalCoreLine($this->putaway, 30)))->toBe(0);
    });

    it('rejects a line quantity above its remaining with the item number', function () {
        reversalCorePost($this->service->draft($this->putaway, [
            new LineReversal(reversalCoreLine($this->putaway, 20), 4),
            new LineReversal(reversalCoreLine($this->putaway, 10), 4),
        ], 'Destino equivocado', $this->user->id));

        $exception = null;

        try {
            $this->service->draft($this->putaway, [new LineReversal(reversalCoreLine($this->putaway, 20), 1)], 'Otra vez', $this->user->id);
        } catch (ReversalExceedsRemaining $caught) {
            $exception = $caught;
        }

        expect($exception)->not->toBeNull()
            ->and($exception->context())->toBe(['item' => 20, 'quantity_remaining' => 0, 'requested' => 1]);
    });

    it('rejects a line that belongs to another operation', function () {
        $other = reversalCorePost(reversalCoreDraft(OperationType::AdjustmentIn, [
            new MovementLine($this->product->id, $this->a->id, 561, 1),
        ], AdjustmentReason::InitialLoad));

        expect(fn () => $this->service->draft($this->putaway, [new LineReversal($this->service->movements($other)->first(), 1)], 'Error', $this->user->id))
            ->toThrow(LogicException::class);
    });
});

describe('selection by item', function () {
    it('expands a transfer item to both lines with the same quantity', function () {
        $transfer = reversalCorePost(reversalCoreDraft(OperationType::Transfer, [
            new MovementLine($this->product->id, $this->origin->id, 931, -5, itemNumber: 10),
            new MovementLine($this->product->id, $this->a->id, 931, 5, itemNumber: 10),
        ]));

        $selection = $this->service->byItem($this->service->movements($transfer), [new ReversalItem(10, 2)]);

        expect(array_map(fn (LineReversal $line): array => [$line->movement->delta, $line->quantity], $selection))
            ->toBe([[-5, 2], [5, 2]]);
    });

    it('selects the remaining of every item when no item is given and rejects when nothing is left', function () {
        $transfer = reversalCorePost(reversalCoreDraft(OperationType::Transfer, [
            new MovementLine($this->product->id, $this->origin->id, 931, -5, itemNumber: 10),
            new MovementLine($this->product->id, $this->a->id, 931, 5, itemNumber: 10),
        ]));

        $selection = $this->service->byItem($this->service->movements($transfer), null);
        reversalCorePost($this->service->draft($transfer, $selection, 'Error', $this->user->id));

        expect(array_map(fn (LineReversal $line): int => $line->quantity, $selection))->toBe([5, 5])
            ->and(fn () => $this->service->byItem($this->service->movements($transfer), null))
            ->toThrow(ReversalExceedsRemaining::class);
    });
});
