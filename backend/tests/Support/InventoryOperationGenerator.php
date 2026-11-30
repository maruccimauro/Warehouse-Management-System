<?php

namespace Tests\Support;

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\ApproveAdjustmentItems;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Actions\RejectAdjustmentItems;
use App\Modules\Inventory\Actions\ReleaseReservation;
use App\Modules\Inventory\Actions\ReserveStock;
use App\Modules\Inventory\Actions\ReverseOperation;
use App\Modules\Inventory\Actions\TransferStock;
use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Data\TransferItem;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Warehouse\Actions\BlockLocation;
use App\Modules\Warehouse\Actions\UnblockLocation;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use App\Shared\Exceptions\DomainException;
use Closure;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Assert;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

/**
 * Generador de la prueba de propiedades del inventario (E3.13, INV-002, D12):
 * cada paso sortea una acción de negocio con datos al azar, válidos o no, y la
 * ejecuta con las Actions reales. Sin dependencias: el motor de números es el
 * Randomizer de PHP con una semilla, así que la misma semilla repite la misma
 * secuencia.
 *
 * Propiedad de cada paso: una acción rechazada con una regla de negocio
 * (DomainException) no deja rastro. Cualquier otra excepción es un defecto.
 * La propiedad de toda la secuencia, la conciliación, la verifica la prueba.
 */
final class InventoryOperationGenerator
{
    /** @var array<string, int> Acciones confirmadas y rechazos por código */
    public array $tally = [];

    private readonly Randomizer $random;

    /**
     * @param  list<Location>  $locations  Ubicaciones de almacenamiento
     * @param  list<Location>  $systemLocations  RECEPCION y PACKING
     * @param  list<Product>  $products
     */
    public function __construct(
        int $seed,
        private readonly Warehouse $warehouse,
        private readonly array $locations,
        private readonly array $systemLocations,
        private readonly array $products,
        private readonly User $operator,
        private readonly User $supervisor,
    ) {
        $this->random = new Randomizer(new Xoshiro256StarStar($seed));
    }

    /**
     * Sortea y ejecuta un paso; devuelve su descripción.
     */
    public function step(int $number): string
    {
        [$label, $action] = $this->pick($number);
        $before = self::fingerprint();

        try {
            $action();
            $this->count('accepted');
        } catch (DomainException $exception) {
            $this->count($exception->errorCode());
            Assert::assertSame($before, self::fingerprint(), "{$label}: rechazada con {$exception->errorCode()} pero dejó cambios.");

            return "{$label} -> {$exception->errorCode()}";
        }

        return "{$label} -> ok";
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function pick(int $number): array
    {
        $weights = [
            'load' => 12, 'adjust' => 12, 'transfer' => 22, 'reverse' => 12, 'reserve' => 10,
            'release' => 6, 'block' => 8, 'unblock' => 7, 'decide' => 6, 'location' => 5,
        ];
        $roll = $this->random->getInt(1, array_sum($weights));

        foreach ($weights as $kind => $weight) {
            $roll -= $weight;

            if ($roll <= 0) {
                return match ($kind) {
                    'load' => $this->load(),
                    'adjust' => $this->adjust(),
                    'transfer' => $this->transfer(),
                    'reverse' => $this->reverse(),
                    'reserve' => $this->reserve($number),
                    'release' => $this->release(),
                    'block' => $this->block(),
                    'unblock' => $this->unblock(),
                    'decide' => $this->decide(),
                    default => $this->toggleLocation(),
                };
            }
        }

        throw new \LogicException('Pesos mal sumados.');
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function load(): array
    {
        [$product, $location, $quantity] = [$this->product(), $this->anyLocation(), $this->quantity()];

        return ["carga {$product->sku} {$location->code} {$quantity}", fn () => app(LoadInitialStock::class)(
            $this->warehouse->id, [new AdjustmentItem($product->id, $location->id, $quantity)], $this->operator->id,
        )];
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function adjust(): array
    {
        $direction = $this->random->getInt(0, 1) === 0 ? MovementDirection::In : MovementDirection::Out;
        $reason = $this->element(AdjustStock::reasonsFor($direction));
        [$product, $location, $quantity] = [$this->product(), $this->anyLocation(), $this->quantity()];

        return ["ajuste {$direction->value} {$reason->value} {$product->sku} {$location->code} {$quantity}", fn () => app(AdjustStock::class)(
            $this->warehouse->id, $direction, $reason, [new AdjustmentItem($product->id, $location->id, $quantity)], $this->operator->id,
        )];
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function transfer(): array
    {
        $product = $this->product();
        $from = $this->random->getInt(1, 10) === 1 ? $this->element($this->systemLocations) : $this->element($this->locations);
        $to = $this->anyLocation();
        $quantity = $this->quantity();

        return ["transferencia {$product->sku} {$from->code} a {$to->code} {$quantity}", fn () => app(TransferStock::class)(
            $this->warehouse->id, [new TransferItem($product->id, $from->id, $to->id, $quantity)], $this->operator->id,
        )];
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function reverse(): array
    {
        $ids = InventoryOperation::query()->orderBy('id')->pluck('id')->all();

        if ($ids === []) {
            return $this->load();
        }

        $operation = InventoryOperation::query()->findOrFail($this->element($ids));
        $items = null;

        if ($this->random->getInt(0, 1) === 1) {
            $itemNumbers = DB::table('stock_movements')->where('operation_id', $operation->id)->distinct()->orderBy('item_number')->pluck('item_number')->all();
            $quantity = $this->random->getInt(0, 2) === 0 ? null : $this->quantity();
            $items = [new ReversalItem((int) $this->element($itemNumbers), $quantity)];
        }

        $detail = $items === null ? 'todo' : "posición {$items[0]->itemNumber} ".($items[0]->quantity ?? 'saldo');

        return ["reversión {$operation->number} {$detail}", fn () => app(ReverseOperation::class)(
            $operation, $items, 'Prueba de propiedades', $this->operator->id,
        )];
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function reserve(int $number): array
    {
        [$product, $location, $quantity] = [$this->product(), $this->anyLocation(), $this->quantity(20)];
        $reference = $this->element(ReservationReference::cases());

        return ["reserva {$product->sku} {$location->code} {$quantity}", fn () => app(ReserveStock::class)(
            $this->warehouse->id, [new ReservationLine($product->id, $location->id, $quantity, $reference, $number)], $this->operator->id,
        )];
    }

    /**
     * Libera una reserva activa: liberar una que no lo está es un error de
     * programación del documento (LogicException), no una regla de negocio.
     *
     * @return array{string, Closure(): mixed}
     */
    private function release(): array
    {
        $ids = DB::table('stock_reservations')->where('status', 'active')->orderBy('id')->pluck('id')->all();

        if ($ids === []) {
            return $this->reserve(0);
        }

        $id = (int) $this->element($ids);

        return ["liberación de reserva {$id}", fn () => app(ReleaseReservation::class)([$id])];
    }

    /**
     * @return array{string, Closure(): mixed}
     */
    private function block(): array
    {
        [$product, $location, $quantity] = [$this->product(), $this->anyLocation(), $this->quantity(20)];

        return ["bloqueo {$product->sku} {$location->code} {$quantity}", fn () => app(BlockStock::class)($this->warehouse->id, [new BlockItem($product->id, $location->id, $quantity, $this->element(StockBlockReason::cases()))], $this->operator->id)[0]];
    }

    /**
     * Libera un bloqueo cualquiera, activo o ya liberado, por una cantidad o
     * por su saldo.
     *
     * @return array{string, Closure(): mixed}
     */
    private function unblock(): array
    {
        $ids = StockBlock::query()->orderBy('id')->pluck('id')->all();

        if ($ids === []) {
            return $this->block();
        }

        $block = StockBlock::query()->findOrFail($this->element($ids));
        $quantity = $this->random->getInt(0, 2) === 0 ? null : $this->quantity(15);

        return ["desbloqueo {$block->id} ".($quantity ?? 'saldo'), fn () => app(UnblockStock::class)((int) $block->stock?->warehouse_id, [new ReleaseItem($block->id, $quantity)], $this->operator->id)];
    }

    /**
     * Aprueba o rechaza una posición pendiente de ajuste; a veces la decide
     * quien la creó, lo que la regla de cuatro ojos rechaza.
     *
     * @return array{string, Closure(): mixed}
     */
    private function decide(): array
    {
        $pending = DB::table('stock_adjustment_items')->where('status', 'pending')->orderBy('id')->get(['adjustment_id', 'item_number'])->all();

        if ($pending === []) {
            return $this->adjust();
        }

        $item = $this->element($pending);
        $adjustment = StockAdjustment::query()->findOrFail($item->adjustment_id);
        $itemNumbers = [(int) $item->item_number];
        $decider = $this->random->getInt(1, 8) === 1 ? $this->operator : $this->supervisor;

        if ($this->random->getInt(0, 2) === 0) {
            return ["rechazo de ajuste {$adjustment->number}/{$item->item_number}", fn () => app(RejectAdjustmentItems::class)(
                $adjustment, $itemNumbers, $decider->id, 'Conteo a repetir',
            )];
        }

        return ["aprobación de ajuste {$adjustment->number}/{$item->item_number}", fn () => app(ApproveAdjustmentItems::class)(
            $adjustment, $itemNumbers, $decider->id,
        )];
    }

    /**
     * Desbloquea la ubicación bloqueada, si hay una, o bloquea una al azar:
     * los movimientos siguientes encuentran ubicaciones en los dos estados,
     * con a lo sumo una bloqueada para que no dominen los rechazos.
     *
     * @return array{string, Closure(): mixed}
     */
    private function toggleLocation(): array
    {
        $blocked = Location::query()->whereKey(array_map(fn (Location $location): int => $location->id, $this->locations))
            ->where('status', LocationStatus::Blocked)
            ->first();

        if ($blocked !== null) {
            return ["desbloqueo de ubicación {$blocked->code}", fn () => app(UnblockLocation::class)($blocked)];
        }

        $location = $this->element($this->locations)->refresh();

        return ["bloqueo de ubicación {$location->code}", fn () => app(BlockLocation::class)($location, 'Prueba de propiedades')];
    }

    private function product(): Product
    {
        return $this->element($this->products);
    }

    /**
     * Una ubicación de almacenamiento, o una de sistema una vez de cada diez.
     */
    private function anyLocation(): Location
    {
        return $this->random->getInt(1, 10) === 1 ? $this->element($this->systemLocations) : $this->element($this->locations);
    }

    /**
     * Cantidad habitual hasta $max, o una grande una vez de cada diez para
     * forzar faltantes y excesos.
     */
    private function quantity(int $max = 40): int
    {
        return $this->random->getInt(1, 10) === 1 ? $this->random->getInt(100, 400) : $this->random->getInt(1, $max);
    }

    /**
     * @template T
     *
     * @param  array<int, T>  $items
     * @return T
     */
    private function element(array $items): mixed
    {
        return $items[$this->random->pickArrayKeys($items, 1)[0]];
    }

    private function count(string $key): void
    {
        $this->tally[$key] = ($this->tally[$key] ?? 0) + 1;
    }

    /**
     * Todo lo que una acción puede cambiar, resumido en una fila.
     *
     * @return array<string, mixed>
     */
    private static function fingerprint(): array
    {
        return (array) DB::selectOne(<<<'SQL'
            SELECT (SELECT count(*) FROM inventory_operations) AS operations,
                   (SELECT count(*) FROM stock_movements) AS movements,
                   (SELECT count(*) FROM audit_logs) AS audits,
                   (SELECT count(*) FROM stocks) AS stocks,
                   (SELECT concat_ws('/', sum(quantity_on_hand), sum(quantity_reserved), sum(quantity_blocked)) FROM stocks) AS quantities,
                   (SELECT concat_ws('/', count(*), sum(quantity_released), count(*) FILTER (WHERE status = 'active')) FROM stock_blocks) AS blocks,
                   (SELECT concat_ws('/', count(*), count(*) FILTER (WHERE status = 'active')) FROM stock_reservations) AS reservations,
                   (SELECT count(*) FROM stock_adjustments) AS adjustments,
                   (SELECT count(*) FILTER (WHERE status = 'pending') FROM stock_adjustment_items) AS pending_items,
                   (SELECT count(*) FILTER (WHERE status = 'blocked') FROM locations) AS blocked_locations
            SQL);
    }
}
