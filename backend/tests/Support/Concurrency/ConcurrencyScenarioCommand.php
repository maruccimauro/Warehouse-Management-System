<?php

namespace Tests\Support\Concurrency;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\ApproveAdjustmentItems;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\RejectAdjustmentItems;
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
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Inventory\Enums\ReservationReference;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Warehouse\Actions\UpdateLocation;
use App\Modules\Warehouse\Actions\UpdateWarehouse;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use App\Shared\Exceptions\ProblemDetailsRenderer;
use App\Shared\Http\Idempotency\Idempotency;
use Illuminate\Console\Command;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use Tests\Fixtures\Modules\Sample\SampleServiceProvider;
use Throwable;

/**
 * Proceso hijo de las pruebas de concurrencia (E3.14). Lo registra
 * AppServiceProvider solo en el entorno testing; ConcurrentRun lanza N copias
 * en paralelo, cada una con su propia conexión.
 *
 * Abre la conexión, espera la barrera de inicio (el bloqueo consultivo que
 * tiene la prueba) y corre el escenario en su transacción, como una Action
 * (DB::transaction con tres intentos por defecto, ADR-004). Imprime una línea
 * JSON con el resultado y los intentos usados: ok; rejected con el código que
 * respondería la API, calculado por ProblemDetailsRenderer; o error con la
 * clase y el mensaje si la API respondería 500. Termina con 0 en los tres
 * casos: un rechazo es un resultado del escenario, no una falla del proceso.
 */
final class ConcurrencyScenarioCommand extends Command
{
    /** Clave del bloqueo consultivo de la barrera (registrada en ADR-003). */
    public const BARRIER_KEY = 999001;

    /** Pausa entre el primer y el segundo bloqueo del escenario deadlock. */
    private const DEADLOCK_PAUSE_SECONDS = 0.5;

    protected $signature = 'testing:concurrency-scenario {scenario} {payload}';

    protected $description = 'Corre un escenario de las pruebas de concurrencia (solo en testing).';

    public function handle(ProblemDetailsRenderer $problems): int
    {
        $payload = json_decode((string) $this->argument('payload'), true, flags: JSON_THROW_ON_ERROR);

        if (! is_array($payload)) {
            throw new InvalidArgumentException('El payload es un objeto JSON.');
        }

        $scenario = (string) $this->argument('scenario');

        if ($scenario === 'http-withdraw') {
            return $this->httpWithdraw($payload);
        }

        $work = match ($scenario) {
            'deadlock' => fn (): ?int => $this->crossLocks($payload),
            'transfer' => fn (): ?int => $this->transfer($payload),
            'withdraw' => fn (): ?int => $this->adjust($payload, MovementDirection::Out, AdjustmentReason::Loss),
            'enter' => fn (): ?int => $this->adjust($payload, MovementDirection::In, AdjustmentReason::Found),
            'decide-adjustment' => fn (): ?int => $this->decideAdjustment($payload),
            'reserve' => fn (): ?int => $this->reserve($payload),
            'reserve-or-withdraw' => fn (): ?int => self::int($payload, 'withdraw') === 1
                ? $this->adjust($payload, MovementDirection::Out, AdjustmentReason::Loss)
                : $this->reserve($payload),
            'block' => fn (): ?int => $this->block($payload),
            'release-block' => fn (): ?int => $this->releaseBlock($payload),
            'reverse' => fn (): ?int => $this->reverse($payload),
            'enter-or-deactivate-warehouse' => fn (): ?int => self::int($payload, 'deactivate') === 1
                ? $this->deactivateWarehouse($payload)
                : $this->adjust($payload, MovementDirection::In, AdjustmentReason::Found),
            'enter-or-deactivate-location' => fn (): ?int => self::int($payload, 'deactivate') === 1
                ? $this->deactivateLocation($payload)
                : $this->adjust($payload, MovementDirection::In, AdjustmentReason::Found),
            default => throw new InvalidArgumentException("Escenario desconocido: {$scenario}."),
        };
        $attempts = 0;

        // La barrera: la prueba tiene el bloqueo exclusivo y lo suelta cuando
        // todos los hijos esperan el compartido.
        DB::select('SELECT pg_advisory_lock_shared(?)', [self::BARRIER_KEY]);
        DB::select('SELECT pg_advisory_unlock_shared(?)', [self::BARRIER_KEY]);

        try {
            $operationId = DB::transaction(function () use ($work, &$attempts): ?int {
                $attempts++;

                return $work();
            }, attempts: self::int($payload, 'attempts', 3));

            $outcome = ['status' => 'ok', 'operation_id' => $operationId];
        } catch (Throwable $exception) {
            $problem = $problems->toProblem($exception);

            $outcome = $problem->status >= 500 && $problem->code === 'INTERNAL_ERROR'
                ? ['status' => 'error', 'class' => $exception::class, 'message' => $exception->getMessage()]
                : ['status' => 'rejected', 'code' => $problem->code, 'http_status' => $problem->status];
        }

        $this->line((string) json_encode([...$outcome, 'attempts' => $attempts]));

        return self::SUCCESS;
    }

    /**
     * Retiro por HTTP con Idempotency-Key (E3.10): la petición atraviesa el
     * kernel completo, con el middleware idempotent dueño de la transacción.
     * El usuario se fija en el guard web, que Sanctum consulta primero.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function httpWithdraw(array $payload): int
    {
        $this->laravel->register(SampleServiceProvider::class);
        Auth::guard('web')->setUser(User::query()->findOrFail(self::int($payload, 'user')));

        $request = Request::create('/api/v1/sample/idempotent/withdraw', 'POST', server: [
            'HTTP_ACCEPT' => 'application/json',
            'CONTENT_TYPE' => 'application/json',
            'HTTP_'.strtoupper(str_replace('-', '_', Idempotency::HEADER)) => (string) ($payload['key'] ?? ''),
        ], content: (string) json_encode([
            'warehouse' => self::int($payload, 'warehouse'),
            'product' => self::int($payload, 'product'),
            'location' => self::int($payload, 'location'),
            'quantity' => self::int($payload, 'quantity'),
        ]));

        DB::select('SELECT pg_advisory_lock_shared(?)', [self::BARRIER_KEY]);
        DB::select('SELECT pg_advisory_unlock_shared(?)', [self::BARRIER_KEY]);

        $response = $this->laravel->make(Kernel::class)->handle($request);
        $body = json_decode((string) $response->getContent(), true);

        $this->line((string) json_encode([
            'status' => 'ok',
            'http_status' => $response->getStatusCode(),
            'body' => $body,
            'replayed' => $response->headers->get(Idempotency::REPLAYED_HEADER) === 'true',
        ]));

        return self::SUCCESS;
    }

    /**
     * Deadlock real (E3.19): toma el bloqueo consultivo first, espera a que el
     * otro proceso tome el suyo y pide second. Dos procesos con las claves
     * cruzadas se esperan mutuamente y PostgreSQL aborta a uno con 40P01.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function crossLocks(array $payload): ?int
    {
        DB::select('SELECT pg_advisory_xact_lock(?)', [self::int($payload, 'first')]);
        DB::select('SELECT pg_sleep(?)', [self::DEADLOCK_PAUSE_SECONDS]);
        DB::select('SELECT pg_advisory_xact_lock(?)', [self::int($payload, 'second')]);

        return null;
    }

    /**
     * Reversión parcial de la posición 1 con la Action de E3.09. Todos los
     * procesos leen el mismo saldo antes de bloquear: el que se pasa lo frena
     * el trigger, que bloquea la línea original (ADR-013).
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function reverse(array $payload): int
    {
        $operation = InventoryOperation::query()->findOrFail(self::int($payload, 'operation'));

        return app(ReverseOperation::class)($operation, [new ReversalItem(1, self::int($payload, 'quantity'))], 'Reversión concurrente', self::int($payload, 'user'))->id;
    }

    /**
     * Desactivación del depósito con la Action de E2 y la verificación de
     * stock de E3.21. No genera operación: devuelve null.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function deactivateWarehouse(array $payload): ?int
    {
        app(UpdateWarehouse::class)(Warehouse::query()->findOrFail(self::int($payload, 'warehouse')), [], false);

        return null;
    }

    /**
     * Desactivación de la ubicación con la Action de E2 y la verificación de
     * stock de E3.21. No genera operación: devuelve null.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function deactivateLocation(array $payload): ?int
    {
        app(UpdateLocation::class)(Location::query()->findOrFail(self::int($payload, 'location')), status: LocationStatus::Inactive);

        return null;
    }

    /**
     * Ajuste de una posición con la Action de E3.05, sin umbral: se
     * contabiliza en el momento. Devuelve la operación del libro.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function adjust(array $payload, MovementDirection $direction, AdjustmentReason $reason): ?int
    {
        $item = new AdjustmentItem(self::int($payload, 'product'), self::int($payload, 'location'), self::int($payload, 'quantity'));
        $adjustment = app(AdjustStock::class)(self::int($payload, 'warehouse'), $direction, $reason, [$item], self::int($payload, 'user'));

        return $adjustment->items()->value('operation_id');
    }

    /**
     * Aprobación o rechazo de una posición de ajuste con las Actions de E3.23
     * (decision approve o reject). Devuelve la operación de la aprobación, o
     * null en un rechazo.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function decideAdjustment(array $payload): ?int
    {
        $adjustment = StockAdjustment::query()->findOrFail(self::int($payload, 'adjustment'));
        $items = [self::int($payload, 'item')];

        if (($payload['decision'] ?? 'approve') === 'reject') {
            app(RejectAdjustmentItems::class)($adjustment, $items, self::int($payload, 'user'), 'Rechazo concurrente');

            return null;
        }

        app(ApproveAdjustmentItems::class)($adjustment, $items, self::int($payload, 'user'));

        return $adjustment->items()->where('item_number', $items[0])->value('operation_id');
    }

    /**
     * Reserva para una línea de pedido con la Action de E3.07. No genera
     * operación: devuelve null.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function reserve(array $payload): ?int
    {
        $line = new ReservationLine(
            self::int($payload, 'product'),
            self::int($payload, 'location'),
            self::int($payload, 'quantity'),
            ReservationReference::CustomerOrderItem,
            self::int($payload, 'reference'),
        );

        app(ReserveStock::class)(self::int($payload, 'warehouse'), [$line], self::int($payload, 'user'));

        return null;
    }

    /**
     * Bloqueo de stock con la Action de E3.08 y E3.20: una posición por cada
     * ubicación de 'locations', en ese orden, o una sola en 'location'. No
     * genera operación: devuelve null.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function block(array $payload): ?int
    {
        $locations = is_array($payload['locations'] ?? null) ? array_map(intval(...), $payload['locations']) : [self::int($payload, 'location')];
        $items = array_map(
            fn (int $location): BlockItem => new BlockItem(self::int($payload, 'product'), $location, self::int($payload, 'quantity'), StockBlockReason::Quarantine),
            array_values($locations),
        );

        app(BlockStock::class)(self::int($payload, 'warehouse'), $items, self::int($payload, 'user'));

        return null;
    }

    /**
     * Liberación parcial de un bloqueo con la Action de E3.08.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function releaseBlock(array $payload): ?int
    {
        $block = StockBlock::query()->with('stock')->findOrFail(self::int($payload, 'block'));
        app(UnblockStock::class)((int) $block->stock?->warehouse_id, [new ReleaseItem($block->id, self::int($payload, 'quantity'))], self::int($payload, 'user'));

        return null;
    }

    /**
     * Transferencia con la Action de E3.04, anidada en la transacción del
     * escenario como en la del middleware idempotent.
     *
     * @param  array<array-key, mixed>  $payload
     */
    private function transfer(array $payload): int
    {
        $item = new TransferItem(self::int($payload, 'product'), self::int($payload, 'from'), self::int($payload, 'to'), self::int($payload, 'quantity'));

        return app(TransferStock::class)(self::int($payload, 'warehouse'), [$item], self::int($payload, 'user'))->id;
    }

    /**
     * @param  array<array-key, mixed>  $payload
     */
    private static function int(array $payload, string $key, ?int $default = null): int
    {
        $value = $payload[$key] ?? $default;

        return is_numeric($value) ? (int) $value : throw new InvalidArgumentException("Falta {$key} en el payload.");
    }
}
