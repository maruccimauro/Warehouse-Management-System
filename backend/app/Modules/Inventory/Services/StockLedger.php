<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Audit\Contracts\AuditLogger;
use App\Modules\Catalog\Enums\ProductStatus;
use App\Modules\Catalog\Models\Product;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Data\MovementLine;
use App\Modules\Inventory\Data\OperationDraft;
use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Enums\ReservationStatus;
use App\Modules\Inventory\Enums\StockBlockStatus;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\LocationBlocked;
use App\Modules\Inventory\Exceptions\LocationCapacityExceeded;
use App\Modules\Inventory\Exceptions\ProductNotOperable;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Exceptions\StockBlockNotActive;
use App\Modules\Inventory\Exceptions\StockBlockReleaseExceedsRemaining;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\MovementType;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Models\StockMovement;
use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Warehouse\Actions\LockActiveWarehouse;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Models\Location;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Motor del libro de inventario (ADR-002): la única clase que escribe en
 * stocks, stock_movements, stock_reservations y stock_blocks. Las Actions de
 * negocio arman un OperationDraft y lo contabilizan con apply, dentro de su
 * propia transacción (DB::transaction(..., attempts: 3), ADR-004).
 *
 * Bloquea en el orden global de ADR-003: depósito (nivel 0), artículos con
 * FOR SHARE (REG-017, fuera de los niveles), ubicaciones por id (nivel 3),
 * existencias con FOR UPDATE en una sola consulta por id (nivel 4), reservas
 * consumidas por id (después de sus existencias) y, en una reversión, las
 * líneas originales en orden ascendente, que bloquea el trigger (nivel 5).
 * Toda validación de cantidades ocurre después de obtener los bloqueos.
 *
 * Un borrador mal armado (sin líneas, delta cero, código que no corresponde
 * al tipo) es un error de programación de la Action: LogicException, 500.
 *
 * Las reservas (E3.07) siguen el mismo orden sin mover stock: reserve crea
 * reservas y suma quantity_reserved; release las libera y lo resta. Las dos
 * trabajan en lote, para que un documento con varias líneas bloquee todas sus
 * existencias por id en una sola consulta y no en el orden de sus líneas. Los
 * bloqueos de stock (E3.08) también: block suma quantity_blocked y unblock lo
 * resta, en una o varias liberaciones.
 */
final class StockLedger
{
    /** Mayor posición que admite stock_movements.item_number (SMALLINT). */
    public const MAX_ITEM_NUMBER = 32767;

    /**
     * Las posiciones se numeran de diez en diez (0010, 0020, 0030) y así se
     * guardan, como las posiciones de los pedidos y las entregas de SAP: se
     * puede insertar una entre dos sin renumerar, y el número que muestran la
     * pantalla, los mensajes, los listados y la reversión es siempre el mismo
     * (D1 del 30/11/2026, regla de diseño de pantallas, punto 5).
     */
    public const ITEM_STEP = 10;

    /** Número de la posición en el lugar $index (desde 0) del documento. */
    public static function itemNumber(int $index): int
    {
        return ($index + 1) * self::ITEM_STEP;
    }

    /** La posición como la muestran la pantalla y los mensajes: 0010. */
    public static function formatItemNumber(int $item): string
    {
        return str_pad((string) $item, 4, '0', STR_PAD_LEFT);
    }

    /** Profundidad de escritura del motor: habilita Stock, StockMovement, StockReservation y StockBlock. */
    private static int $applying = 0;

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly LockActiveWarehouse $lockActiveWarehouse,
    ) {}

    /**
     * Si el motor está escribiendo; lo consulta WrittenOnlyByStockLedger.
     */
    public static function isApplying(): bool
    {
        return self::$applying > 0;
    }

    public function apply(OperationDraft $draft): InventoryOperation
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('StockLedger::apply se invoca dentro de la transacción de la Action.');
        }

        self::validateDraft($draft);

        ($this->lockActiveWarehouse)($draft->warehouseId);
        $products = $this->lockProducts($draft);
        $locations = $this->lockLocations($draft);
        $stocks = $this->lockStocks($draft);
        $reservations = $this->lockReservations($draft, $stocks);

        $this->checkAvailability($draft, $stocks, $products, $locations);

        $operation = self::writing(fn (): InventoryOperation => $this->record($draft, $stocks, $reservations));

        $this->audit->record('inventory_operation.created', $operation, $operation->warehouse_id, null, [
            'number' => $operation->number,
            'type' => $operation->type->value,
            'reason_code' => $operation->reason_code?->value,
            'reference_type' => $operation->reference_type,
            'reference_id' => $operation->reference_id,
            'reverses_operation_id' => $operation->reverses_operation_id,
            'lines' => count($draft->lines),
        ], $operation->id);

        return $operation;
    }

    /**
     * Reserva stock para los documentos de las líneas (INV-005). Bloquea el
     * depósito (nivel 0), las ubicaciones con FOR SHARE por id (nivel 3) y las
     * existencias con FOR UPDATE por id en una sola consulta (nivel 4), y
     * valida bajo bloqueo: ubicación activa (INV-009) y disponible suficiente
     * para todo lo que el lote reserva sobre cada existencia. Lo que falta es
     * RESERVED_STOCK_NOT_AVAILABLE si el físico sin bloquear alcanza, e
     * INSUFFICIENT_STOCK si no, como en un retiro. Una existencia que no
     * existe no tiene stock: no se crea.
     *
     * No valida el estado del artículo: una reserva no es un movimiento, y el
     * documento que la pide aplica REG-017 a su propia alta. Tampoco rechaza
     * las ubicaciones de sistema: PACKING y RECEPCION se reservan (pick y
     * solicitud de guardado).
     *
     * @param  list<ReservationLine>  $lines
     * @return Collection<int, StockReservation> En el orden de las líneas
     *
     * @throws LocationBlocked
     * @throws ReservedStockNotAvailable
     * @throws InsufficientStock
     */
    public function reserve(int $warehouseId, array $lines, int $createdBy): Collection
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('StockLedger::reserve se invoca dentro de la transacción de la Action.');
        }

        if ($lines === []) {
            throw new LogicException('Una reserva tiene al menos una línea.');
        }

        /** @var array<string, array{int, int, int}> $requested artículo, ubicación y cantidad por existencia */
        $requested = [];

        foreach ($lines as $line) {
            if ($line->quantity <= 0) {
                throw new LogicException('Una reserva compromete una cantidad mayor que cero.');
            }

            $key = self::stockKey($line->productId, $line->locationId);
            $requested[$key] = [$line->productId, $line->locationId, ($requested[$key][2] ?? 0) + $line->quantity];
        }

        ($this->lockActiveWarehouse)($warehouseId);
        $locations = $this->lockReservedLocations($warehouseId, $lines);
        $stocks = self::lockExistingStocks($warehouseId, array_map(fn (array $entry): array => [$entry[0], $entry[1]], array_values($requested)));

        foreach ($requested as $key => [$productId, $locationId, $quantity]) {
            $stock = $stocks->get($key);

            if ($stock !== null && $quantity <= $stock->quantity_available) {
                continue;
            }

            $stock ??= new Stock(['warehouse_id' => $warehouseId, 'product_id' => $productId, 'location_id' => $locationId]);
            $product = Product::query()->findOrFail($productId);
            /** @var Location $location */
            $location = $locations->get($locationId);

            throw $quantity <= $stock->quantity_on_hand - $stock->quantity_blocked
                ? new ReservedStockNotAvailable($stock, $product, $location, $quantity)
                : new InsufficientStock($stock, $product, $location, $quantity);
        }

        /** @var Collection<int, StockReservation> $reservations */
        $reservations = self::writing(function () use ($lines, $stocks, $createdBy): Collection {
            $created = new Collection;

            foreach ($lines as $line) {
                $stock = self::stockOf($stocks, $line->productId, $line->locationId);
                $stock->quantity_reserved += $line->quantity;

                $created->push(StockReservation::query()->create([
                    'stock_id' => $stock->id,
                    'reference_type' => $line->referenceType,
                    'reference_id' => $line->referenceId,
                    'quantity' => $line->quantity,
                    'created_by' => $createdBy,
                ]));
            }

            $stocks->each(fn (Stock $stock): bool => $stock->save());

            return $created;
        });

        foreach ($reservations as $reservation) {
            $this->audit->record('stock_reservation.created', $reservation, $warehouseId, null, self::reservationAudit($reservation));
        }

        return $reservations;
    }

    /**
     * Libera reservas activas enteras (DM-12): pasan a released y su cantidad
     * deja de estar comprometida. Para reservar menos se libera y se vuelve a
     * reservar por el saldo; lo consumido lo resuelve apply al retirar.
     *
     * Lee las reservas sin bloqueo para conocer sus existencias (stock_id no
     * cambia), bloquea el depósito, las existencias por id y después las
     * reservas por id, y recién entonces exige que sigan activas. Una reserva
     * que no está activa es un error del documento, que la eligió bajo su
     * propio bloqueo: LogicException. No valida ubicaciones ni artículos:
     * liberar siempre se admite, también en una ubicación bloqueada.
     *
     * @param  list<int>  $reservationIds
     * @return Collection<int, StockReservation> Ordenadas por id
     */
    public function release(array $reservationIds): Collection
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('StockLedger::release se invoca dentro de la transacción de la Action.');
        }

        $ids = array_values(array_unique($reservationIds));
        sort($ids);

        if ($ids === [] || count($ids) !== count($reservationIds)) {
            throw new LogicException('Una liberación indica al menos una reserva, cada una una sola vez.');
        }

        $preview = StockReservation::query()->whereKey($ids)->with('stock')->get();

        if ($preview->count() !== count($ids)) {
            throw (new ModelNotFoundException)->setModel(StockReservation::class, array_values(array_diff($ids, $preview->modelKeys())));
        }

        $warehouseIds = $preview->map(fn (StockReservation $reservation): int => (int) $reservation->stock?->warehouse_id)->unique();

        if ($warehouseIds->count() !== 1) {
            throw new LogicException('Una liberación es de reservas de un mismo depósito.');
        }

        $warehouseId = (int) $warehouseIds->first();

        ($this->lockActiveWarehouse)($warehouseId);
        $stockIds = $preview->pluck('stock_id')->unique()->sort()->values()->all();
        $stocks = Stock::query()->whereKey($stockIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $reservations = StockReservation::query()->whereKey($ids)->orderBy('id')->lockForUpdate()->get();

        foreach ($reservations as $reservation) {
            if ($reservation->status !== ReservationStatus::Active) {
                throw new LogicException("La reserva {$reservation->id} no está activa.");
            }
        }

        $now = Carbon::now();

        self::writing(function () use ($reservations, $stocks, $now): void {
            foreach ($reservations as $reservation) {
                /** @var Stock $stock */
                $stock = $stocks->get($reservation->stock_id);
                $stock->quantity_reserved -= $reservation->quantity;
                $reservation->forceFill(['status' => ReservationStatus::Released, 'resolved_at' => $now])->save();
            }

            $stocks->each(fn (Stock $stock): bool => $stock->save());
        });

        foreach ($reservations as $reservation) {
            $this->audit->record('stock_reservation.released', $reservation, $warehouseId, ['status' => ReservationStatus::Active->value], [
                ...self::reservationAudit($reservation),
                'status' => ReservationStatus::Released->value,
            ]);
        }

        return $reservations;
    }

    /**
     * Bloquea cantidades de una o varias existencias (E3.08, E3.20, REG-026):
     * cada posición queda en cuarentena sin moverse, como un bloqueo propio con
     * su motivo. Bloquea el depósito (nivel 0) y todas las existencias con FOR
     * UPDATE por id en una sola consulta (nivel 4), valida todas las
     * posiciones y recién entonces escribe: si una falla, no se graba ninguna
     * (regla todo o nada). Toma solo del disponible, descontando lo que ya
     * tomaron las posiciones anteriores sobre la misma existencia; si no
     * alcanza, el error es el de un retiro (RESERVED_STOCK_NOT_AVAILABLE o
     * INSUFFICIENT_STOCK) con la posición.
     *
     * No valida el estado de la ubicación ni el del artículo: bloquear no
     * mueve stock y protege mercadería que puede estar justamente en una
     * ubicación bloqueada o ser de un artículo bloqueado.
     *
     * @param  list<BlockItem>  $items
     * @return list<StockBlock>
     *
     * @throws ReservedStockNotAvailable
     * @throws InsufficientStock
     */
    public function block(int $warehouseId, array $items, int $createdBy): array
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('StockLedger::block se invoca dentro de la transacción de la Action.');
        }

        if ($items === []) {
            throw new LogicException('Un bloqueo tiene al menos una posición.');
        }

        foreach ($items as $item) {
            if ($item->quantity <= 0) {
                throw new LogicException('Un bloqueo inmoviliza una cantidad mayor que cero.');
            }
        }

        ($this->lockActiveWarehouse)($warehouseId);
        $locationIds = array_values(array_unique(array_map(fn (BlockItem $item): int => $item->locationId, $items)));
        $locations = self::locationsOf($warehouseId, $locationIds)->get()->keyBy('id');
        $pairs = array_map(fn (BlockItem $item): array => [$item->productId, $item->locationId], $items);
        $stocks = self::lockExistingStocks($warehouseId, $pairs);

        foreach ($items as $index => $item) {
            $location = $locations->get($item->locationId) ?? throw (new ModelNotFoundException)->setModel(Location::class, [$item->locationId]);
            $stock = $stocks->get(self::stockKey($item->productId, $item->locationId));

            if ($stock === null || $item->quantity > $stock->quantity_available) {
                $stock ??= new Stock(['warehouse_id' => $warehouseId, 'product_id' => $item->productId, 'location_id' => $item->locationId]);
                $product = Product::query()->findOrFail($item->productId);
                $number = self::itemNumber($index);

                throw $item->quantity <= $stock->quantity_on_hand - $stock->quantity_blocked
                    ? new ReservedStockNotAvailable($stock, $product, $location, $item->quantity, $number)
                    : new InsufficientStock($stock, $product, $location, $item->quantity, $number);
            }

            // En memoria: la posición siguiente sobre la misma existencia ve
            // el disponible que deja esta.
            $stock->quantity_blocked += $item->quantity;
        }

        $blocks = self::writing(function () use ($stocks, $items, $createdBy): array {
            foreach ($stocks as $stock) {
                $stock->save();
            }

            return array_map(fn (BlockItem $item): StockBlock => StockBlock::query()->create([
                'stock_id' => $stocks->get(self::stockKey($item->productId, $item->locationId))?->id,
                'quantity' => $item->quantity,
                'reason_code' => $item->reason,
                'notes' => $item->notes,
                'created_by' => $createdBy,
            ]), $items);
        });

        foreach ($blocks as $block) {
            $this->audit->record('stock_block.created', $block, $warehouseId, null, [
                'stock_id' => $block->stock_id,
                'quantity' => $block->quantity,
                'reason_code' => $block->reason_code->value,
                'notes' => $block->notes,
            ]);
        }

        return $blocks;
    }

    /**
     * Libera uno o varios bloqueos de un depósito (E3.08, E3.20, REG-026):
     * cada posición devuelve al disponible la cantidad indicada, o lo que le
     * queda al bloqueo si no se indica. Se puede liberar en varias veces hasta
     * agotarlo; el bloqueo pasa a released cuando no le queda nada. Bloquea el
     * depósito, las existencias y después los bloqueos, todos con FOR UPDATE
     * por id, y recién entonces valida cada posición: dos liberaciones
     * simultáneas no suman más que el bloqueo. Todo o nada: si una posición
     * falla, no se libera ninguna y el error lleva la posición.
     *
     * Liberar siempre se admite, también en una ubicación bloqueada.
     *
     * @param  list<ReleaseItem>  $items
     * @return list<StockBlock>
     *
     * @throws StockBlockNotActive
     * @throws StockBlockReleaseExceedsRemaining
     */
    public function unblock(int $warehouseId, array $items, int $releasedBy): array
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('StockLedger::unblock se invoca dentro de la transacción de la Action.');
        }

        if ($items === []) {
            throw new LogicException('Un desbloqueo tiene al menos una posición.');
        }

        foreach ($items as $item) {
            if ($item->quantity !== null && $item->quantity <= 0) {
                throw new LogicException('Una liberación devuelve una cantidad mayor que cero.');
            }
        }

        $ids = array_values(array_unique(array_map(fn (ReleaseItem $item): int => $item->blockId, $items)));

        if (count($ids) !== count($items)) {
            throw new LogicException('Un desbloqueo libera cada bloqueo en una sola posición.');
        }

        ($this->lockActiveWarehouse)($warehouseId);
        $stockIds = StockBlock::query()->whereKey($ids)->pluck('stock_id')->unique()->values()->all();
        $stocks = Stock::query()->where('warehouse_id', $warehouseId)->whereKey($stockIds)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $blocks = StockBlock::query()->whereKey($ids)->whereIn('stock_id', $stocks->keys()->all())->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $released = [];

        foreach ($items as $index => $item) {
            $block = $blocks->get($item->blockId) ?? throw (new ModelNotFoundException)->setModel(StockBlock::class, [$item->blockId]);
            $number = self::itemNumber($index);

            if ($block->status !== StockBlockStatus::Active) {
                throw new StockBlockNotActive($block, $number);
            }

            $quantity = $item->quantity ?? $block->quantity_remaining;

            if ($quantity > $block->quantity_remaining) {
                throw new StockBlockReleaseExceedsRemaining($block, $quantity, $number);
            }

            $released[$block->id] = $quantity;
        }

        $before = $blocks->map(fn (StockBlock $block): array => ['quantity_released' => $block->quantity_released, 'status' => $block->status->value]);

        $result = self::writing(function () use ($items, $blocks, $stocks, $released, $releasedBy): array {
            $now = Carbon::now();
            $result = [];

            foreach ($items as $item) {
                $block = $blocks->get($item->blockId) ?? throw new LogicException('El bloqueo se validó antes de escribir.');
                $stock = $stocks->get($block->stock_id) ?? throw new LogicException('La existencia se bloqueó antes de escribir.');
                $stock->quantity_blocked -= $released[$block->id];
                $block->quantity_released += $released[$block->id];

                if ($block->quantity_remaining === 0) {
                    $block->forceFill(['status' => StockBlockStatus::Released, 'released_by' => $releasedBy, 'released_at' => $now]);
                }

                $block->save();
                $result[] = $block;
            }

            foreach ($stocks as $stock) {
                $stock->save();
            }

            return $result;
        });

        foreach ($result as $block) {
            $this->audit->record('stock_block.released', $block, $warehouseId, $before->get($block->id), [
                'quantity' => $released[$block->id],
                'quantity_released' => $block->quantity_released,
                'status' => $block->status->value,
            ]);
        }

        return $result;
    }

    /**
     * Habilita la escritura de los modelos del libro mientras corre $write.
     *
     * @template T
     *
     * @param  callable(): T  $write
     * @return T
     */
    private static function writing(callable $write): mixed
    {
        self::$applying++;

        try {
            return $write();
        } finally {
            self::$applying--;
        }
    }

    /**
     * @return array<string, mixed>
     */
    private static function reservationAudit(StockReservation $reservation): array
    {
        return [
            'stock_id' => $reservation->stock_id,
            'reference_type' => $reservation->reference_type->value,
            'reference_id' => $reservation->reference_id,
            'quantity' => $reservation->quantity,
        ];
    }

    /**
     * Ubicaciones de las reservas con FOR SHARE por id (nivel 3), activas.
     *
     * @param  list<ReservationLine>  $lines
     * @return Collection<int, Location>
     */
    private function lockReservedLocations(int $warehouseId, array $lines): Collection
    {
        $ids = array_values(array_unique(array_map(fn (ReservationLine $line): int => $line->locationId, $lines)));
        sort($ids);

        $locations = self::locationsOf($warehouseId, $ids)->orderBy('id')->sharedLock()->get()->keyBy('id');

        if ($locations->count() !== count($ids)) {
            throw (new ModelNotFoundException)->setModel(Location::class, array_values(array_diff($ids, $locations->keys()->all())));
        }

        foreach ($locations as $location) {
            if ($location->status !== LocationStatus::Active) {
                throw new LocationBlocked($location);
            }
        }

        return $locations;
    }

    /**
     * Paso 1: coherencia del borrador con el tipo de operación (DM-09).
     */
    private static function validateDraft(OperationDraft $draft): void
    {
        if ($draft->lines === []) {
            throw new LogicException('Una operación de inventario tiene al menos una línea.');
        }

        $isReversal = $draft->type === OperationType::Reversal;
        $isAdjustment = in_array($draft->type, [OperationType::AdjustmentIn, OperationType::AdjustmentOut], true);

        if ($isReversal !== ($draft->reversesOperationId !== null)) {
            throw new LogicException('Solo una reversión indica la operación que revierte, y siempre la indica.');
        }

        if ($isAdjustment !== ($draft->reasonCode !== null)) {
            throw new LogicException('Solo un ajuste lleva motivo, y siempre lo lleva (INV-008).');
        }

        $allowedCodes = $draft->type->movementCodes($draft->reasonCode);
        $catalog = MovementType::query()->get()->map(fn (MovementType $type): string => $type->code.':'.$type->direction->value)->all();
        $stockKeys = [];
        $reservationIds = [];

        foreach ($draft->lines as $line) {
            if ($line->delta === 0) {
                throw new LogicException('Una línea mueve una cantidad distinta de cero.');
            }

            $direction = $line->delta > 0 ? MovementDirection::In : MovementDirection::Out;

            if (! in_array($line->movementCode.':'.$direction->value, $catalog, true)
                || ($allowedCodes !== null && ! in_array($line->movementCode, $allowedCodes, true))) {
                throw new LogicException("El código {$line->movementCode} con dirección {$direction->value} no corresponde a una operación {$draft->type->value}.");
            }

            if ($isReversal !== ($line->reversesMovementId !== null)) {
                throw new LogicException('Cada línea de una reversión indica la línea original, y solo ellas.');
            }

            if ($line->reservationId !== null) {
                if ($line->delta > 0 || in_array($line->reservationId, $reservationIds, true)) {
                    throw new LogicException('Una reserva la consume un único retiro de la operación.');
                }

                $reservationIds[] = $line->reservationId;
            }

            $key = self::stockKey($line->productId, $line->locationId);

            if (isset($stockKeys[$key])) {
                throw new LogicException('Una operación mueve cada existencia en una sola línea (INV-004).');
            }

            $stockKeys[$key] = true;
        }

        self::validateItemNumbers($draft);
    }

    /**
     * Posiciones de la operación (stock_movements.item_number): o las indica
     * cada línea o ninguna, y entonces se numeran en el orden del borrador.
     * Una transferencia siempre las indica, y cada posición tiene exactamente
     * una salida y una entrada del mismo artículo por la misma cantidad.
     */
    private static function validateItemNumbers(OperationDraft $draft): void
    {
        $numbered = array_filter($draft->lines, fn (MovementLine $line): bool => $line->itemNumber !== null);
        $isTransfer = $draft->type === OperationType::Transfer;

        if ($numbered === [] && ! $isTransfer) {
            return;
        }

        if (count($numbered) !== count($draft->lines)) {
            throw new LogicException('Las líneas indican todas su posición, o ninguna (una transferencia siempre la indica).');
        }

        /** @var array<int, array{in?: MovementLine, out?: MovementLine}> $items */
        $items = [];

        foreach ($draft->lines as $line) {
            $item = (int) $line->itemNumber;
            $direction = $line->delta > 0 ? 'in' : 'out';

            if ($item < 1 || $item > self::MAX_ITEM_NUMBER || isset($items[$item][$direction])) {
                throw new LogicException("La posición {$item} no es válida o repite una línea de la misma dirección.");
            }

            $items[$item][$direction] = $line;
        }

        if (! $isTransfer) {
            return;
        }

        foreach ($items as $item => $pair) {
            $out = $pair['out'] ?? null;
            $in = $pair['in'] ?? null;

            if ($out === null || $in === null || $out->productId !== $in->productId || $out->delta !== -$in->delta) {
                throw new LogicException("La posición {$item} de la transferencia no tiene una salida y una entrada del mismo artículo por la misma cantidad.");
            }
        }
    }

    /**
     * Paso 3: artículos con FOR SHARE y su estado (REG-017).
     *
     * @return Collection<int, Product>
     */
    private function lockProducts(OperationDraft $draft): Collection
    {
        $ids = array_values(array_unique(array_map(fn (MovementLine $line): int => $line->productId, $draft->lines)));
        sort($ids);

        $products = Product::query()->whereKey($ids)->orderBy('id')->sharedLock()->get()->keyBy('id');

        if ($products->count() !== count($ids)) {
            throw (new ModelNotFoundException)->setModel(Product::class, array_values(array_diff($ids, $products->keys()->all())));
        }

        foreach ($products as $product) {
            if ($product->status === ProductStatus::Blocked && ! $draft->type->admitsBlockedProduct()) {
                throw new ProductNotOperable($product, $draft->type);
            }
        }

        return $products;
    }

    /**
     * Paso 4: ubicaciones por id (nivel 3). FOR SHARE para mover; FOR NO KEY
     * UPDATE para la que recibe unidades y tiene max_units, de modo que dos
     * entradas simultáneas validen la capacidad una después de la otra (D4).
     * El modo se elige con una lectura previa sin bloqueo; si max_units
     * apareció entre esa lectura y el bloqueo, se toma el modo excluyente
     * antes de validar.
     *
     * @return Collection<int, Location>
     */
    private function lockLocations(OperationDraft $draft): Collection
    {
        $incoming = [];

        foreach ($draft->lines as $line) {
            $incoming[$line->locationId] = ($incoming[$line->locationId] ?? 0) + $line->delta;
        }

        $ids = array_keys($incoming);
        sort($ids);

        $preview = self::locationsOf($draft->warehouseId, $ids)->get()->keyBy('id');

        if ($preview->count() !== count($ids)) {
            throw (new ModelNotFoundException)->setModel(Location::class, array_values(array_diff($ids, $preview->keys()->all())));
        }

        $locations = new Collection;

        foreach ($ids as $id) {
            $checksCapacity = $draft->type->checksCapacity() && $incoming[$id] > 0;
            $exclusive = $checksCapacity && $preview->get($id)?->max_units !== null;
            $location = self::lockLocation($draft->warehouseId, $id, $exclusive);

            if ($checksCapacity && ! $exclusive && $location->max_units !== null) {
                $location = self::lockLocation($draft->warehouseId, $id, true);
            }

            if ($location->status !== LocationStatus::Active) {
                throw new LocationBlocked($location);
            }

            if ($checksCapacity && $location->max_units !== null) {
                $current = (int) Stock::query()->where('location_id', $id)->sum('quantity_on_hand');

                if ($current + $incoming[$id] > $location->max_units) {
                    throw new LocationCapacityExceeded($location, $current, $incoming[$id]);
                }
            }

            $locations->put($id, $location);
        }

        return $locations;
    }

    /**
     * @param  list<int>  $ids
     * @return Builder<Location>
     */
    private static function locationsOf(int $warehouseId, array $ids): Builder
    {
        return Location::query()->where('warehouse_id', $warehouseId)->whereKey($ids);
    }

    private static function lockLocation(int $warehouseId, int $id, bool $exclusive): Location
    {
        return self::locationsOf($warehouseId, [$id])->lock($exclusive ? 'for no key update' : 'for share')->firstOrFail();
    }

    /**
     * Pasos 5 y 6: crea las existencias que faltan y bloquea todas las de la
     * operación con FOR UPDATE, por id, en una sola consulta (nivel 4). El
     * INSERT nombra la restricción única en lugar de inferirla de lot_id nulo;
     * dos altas simultáneas de la misma existencia se esperan y una no hace
     * nada.
     *
     * @return Collection<string, Stock>
     */
    private function lockStocks(OperationDraft $draft): Collection
    {
        $pairs = array_map(fn (MovementLine $line): array => [$line->productId, $line->locationId], $draft->lines);
        sort($pairs);

        $bindings = [];

        foreach ($pairs as [$productId, $locationId]) {
            array_push($bindings, $draft->warehouseId, $locationId, $productId);
        }

        $values = implode(', ', array_fill(0, count($pairs), '(?, ?, ?)'));

        DB::insert(
            "INSERT INTO stocks (warehouse_id, location_id, product_id) VALUES {$values} ON CONFLICT ON CONSTRAINT stocks_product_id_location_id_lot_id_unique DO NOTHING",
            $bindings,
        );

        return self::lockExistingStocks($draft->warehouseId, $pairs);
    }

    /**
     * Existencias sin lote de los pares [artículo, ubicación], con FOR UPDATE
     * por id en una sola consulta (nivel 4). Las que no existen no aparecen.
     *
     * @param  list<array{int, int}>  $pairs
     * @return Collection<string, Stock>
     */
    private static function lockExistingStocks(int $warehouseId, array $pairs): Collection
    {
        return Stock::query()
            ->where('warehouse_id', $warehouseId)
            ->whereNull('lot_id')
            ->where(function (Builder $query) use ($pairs): void {
                foreach ($pairs as [$productId, $locationId]) {
                    $query->orWhere(fn (Builder $pair) => $pair->where('product_id', $productId)->where('location_id', $locationId));
                }
            })
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy(fn (Stock $stock): string => self::stockKey($stock->product_id, $stock->location_id));
    }

    /**
     * Reservas que consumen los retiros, con FOR UPDATE por id, después de sus
     * existencias. Una reserva que no está activa, que es de otra existencia o
     * que no cubre el retiro es un error de la Action que la eligió.
     *
     * @param  Collection<string, Stock>  $stocks
     * @return Collection<int, StockReservation>
     */
    private function lockReservations(OperationDraft $draft, Collection $stocks): Collection
    {
        $lines = array_filter($draft->lines, fn (MovementLine $line): bool => $line->reservationId !== null);

        if ($lines === []) {
            return new Collection;
        }

        $ids = array_map(fn (MovementLine $line): int => (int) $line->reservationId, $lines);
        sort($ids);

        $reservations = StockReservation::query()->whereKey($ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');

        foreach ($lines as $line) {
            $reservation = $reservations->get((int) $line->reservationId);
            $stock = $stocks->get(self::stockKey($line->productId, $line->locationId));

            if ($reservation === null
                || $reservation->status !== ReservationStatus::Active
                || $reservation->stock_id !== $stock?->id
                || -$line->delta > $reservation->quantity) {
                throw new LogicException("La reserva {$line->reservationId} no está activa, es de otra existencia o no cubre el retiro.");
            }
        }

        return $reservations;
    }

    /**
     * Paso 7: un retiro sin reserva no toma lo reservado ni lo bloqueado
     * (INV-001, INV-005). Si el físico sin bloquear alcanza, lo que falta está
     * reservado: RESERVED_STOCK_NOT_AVAILABLE; si no, INSUFFICIENT_STOCK. Un
     * retiro con reserva la consume, y la reserva ya está dentro del físico
     * por stocks_committed_within_on_hand_check.
     *
     * @param  Collection<string, Stock>  $stocks
     * @param  Collection<int, Product>  $products
     * @param  Collection<int, Location>  $locations
     */
    private function checkAvailability(OperationDraft $draft, Collection $stocks, Collection $products, Collection $locations): void
    {
        foreach ($draft->lines as $line) {
            if ($line->delta > 0 || $line->reservationId !== null) {
                continue;
            }

            $stock = self::stockOf($stocks, $line->productId, $line->locationId);
            $requested = -$line->delta;

            if ($requested <= $stock->quantity_available) {
                continue;
            }

            /** @var Product $product */
            $product = $products->get($line->productId);
            /** @var Location $location */
            $location = $locations->get($line->locationId);

            throw $requested <= $stock->quantity_on_hand - $stock->quantity_blocked
                ? new ReservedStockNotAvailable($stock, $product, $location, $requested, $line->itemNumber)
                : new InsufficientStock($stock, $product, $location, $requested, $line->itemNumber);
        }
    }

    /**
     * Paso 8: cabecera, saldos y líneas con balance_after. En una reversión,
     * las líneas se insertan en orden ascendente de la línea original, porque
     * el trigger la bloquea al insertar (nivel 5).
     *
     * @param  Collection<string, Stock>  $stocks
     * @param  Collection<int, StockReservation>  $reservations
     */
    private function record(OperationDraft $draft, Collection $stocks, Collection $reservations): InventoryOperation
    {
        $now = Carbon::now();

        $operation = InventoryOperation::query()->create([
            'number' => InventoryOperation::nextNumber(),
            'type' => $draft->type,
            'warehouse_id' => $draft->warehouseId,
            'reference_type' => $draft->referenceType,
            'reference_id' => $draft->referenceId,
            'reverses_operation_id' => $draft->reversesOperationId,
            'reason_code' => $draft->reasonCode,
            'notes' => $draft->notes,
            'idempotency_key' => $draft->idempotencyKey,
            'performed_by' => $draft->performedBy,
            'performed_at' => $now,
        ]);

        // Sin posición indicada, cada línea es una posición en el orden del
        // borrador, de diez en diez; se numera antes de reordenar las líneas de
        // una reversión.
        $lines = array_map(
            fn (MovementLine $line, int $index): array => [$line, $line->itemNumber ?? self::itemNumber($index)],
            $draft->lines,
            array_keys($draft->lines),
        );

        if ($draft->type === OperationType::Reversal) {
            usort($lines, fn (array $a, array $b): int => $a[0]->reversesMovementId <=> $b[0]->reversesMovementId);
        }

        $movements = new Collection;

        foreach ($lines as [$line, $itemNumber]) {
            $stock = self::stockOf($stocks, $line->productId, $line->locationId);
            $reservation = $line->reservationId !== null ? $reservations->get($line->reservationId) : null;

            $stock->quantity_on_hand += $line->delta;
            $stock->last_movement_at = $now;

            if ($reservation !== null) {
                // La línea resuelve la reserva entera: consume lo retirado y
                // libera el resto (stock_reservations_active_unconsumed_check).
                $stock->quantity_reserved -= $reservation->quantity;
                $reservation->forceFill([
                    'status' => ReservationStatus::Consumed,
                    'quantity_consumed' => -$line->delta,
                    'consumed_by_operation_id' => $operation->id,
                    'resolved_at' => $now,
                ])->save();
            }

            $stock->save();

            $movements->push(StockMovement::query()->create([
                'operation_id' => $operation->id,
                'item_number' => $itemNumber,
                'warehouse_id' => $draft->warehouseId,
                'stock_id' => $stock->id,
                'product_id' => $stock->product_id,
                'location_id' => $stock->location_id,
                'movement_code' => $line->movementCode,
                'delta' => $line->delta,
                'balance_after' => $stock->quantity_on_hand,
                'reservation_id' => $line->reservationId,
                'reverses_movement_id' => $line->reversesMovementId,
            ]));
        }

        return $operation->setRelation('movements', $movements);
    }

    /**
     * @param  Collection<string, Stock>  $stocks
     */
    private static function stockOf(Collection $stocks, int $productId, int $locationId): Stock
    {
        return $stocks->get(self::stockKey($productId, $locationId))
            ?? throw new LogicException('La existencia de la línea no quedó bloqueada.');
    }

    private static function stockKey(int $productId, int $locationId): string
    {
        return $productId.':'.$locationId;
    }
}
