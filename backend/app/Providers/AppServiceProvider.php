<?php

namespace App\Providers;

use App\Shared\Database\DatabaseErrorTranslator;
use App\Shared\Database\PostgresConcurrencyErrorDetector;
use App\Shared\Exceptions\ProblemDetailsRenderer;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Contracts\Database\ConcurrencyErrorDetector;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /** Por nombre: el código de la aplicación no importa clases de tests/. */
    private const CONCURRENCY_SCENARIO_COMMAND = 'Tests\\Support\\Concurrency\\ConcurrencyScenarioCommand';

    public function register(): void
    {
        // Una sola instancia: los módulos registran sus traducciones en boot().
        $this->app->singleton(DatabaseErrorTranslator::class);

        // Reintento de DB::transaction por SQLSTATE, sin depender del idioma
        // del servidor (ADR-004).
        $this->app->singleton(ConcurrencyErrorDetector::class, PostgresConcurrencyErrorDetector::class);

        $this->app->singleton(ProblemDetailsRenderer::class, fn (Application $app): ProblemDetailsRenderer => new ProblemDetailsRenderer(
            $app->make(DatabaseErrorTranslator::class),
            $app->make(ConcurrencyErrorDetector::class),
            (bool) $app->make('config')->get('app.debug'),
        ));
    }

    public function boot(): void
    {
        // TIMESTAMPTZ sin precisión explícita (microsegundos), como el DDL de
        // database-design.md. Laravel usa precisión 0 por defecto.
        Schema::defaultTimePrecision(null);

        $this->configureRateLimits();

        // Proceso hijo de las pruebas de concurrencia (E3.14): solo en testing
        // y solo si el código de pruebas está instalado (autoload-dev).
        if ($this->app->environment('testing') && $this->app->runningInConsole() && class_exists(self::CONCURRENCY_SCENARIO_COMMAND)) {
            $this->commands([self::CONCURRENCY_SCENARIO_COMMAND]);
        }
    }

    /**
     * Límites de peticiones (E8 S-03), leídos en cada petición de
     * config/wms.php: el exceso responde 429 TOO_MANY_REQUESTS con
     * Retry-After (ADR-010). El de login y el de cambio de contraseña los
     * define Identity.
     */
    private function configureRateLimits(): void
    {
        RateLimiter::for('api', function (Request $request): Limit {
            $user = self::requester($request);

            return $user === null
                ? Limit::perMinute(self::perMinute('guest_per_minute'))->by('api:ip:'.$request->ip())
                : Limit::perMinute(self::perMinute('api_per_minute'))->by('api:user:'.$user);
        });

        // Las rutas que la usan exigen sesión (auth:sanctum antes del límite).
        RateLimiter::for('stock-postings', function (Request $request): Limit {
            $user = self::requester($request);

            return Limit::perMinute(self::perMinute('stock_postings_per_minute'))
                ->by('stock-postings:'.($user === null ? 'ip:'.$request->ip() : 'user:'.$user));
        });
    }

    private static function perMinute(string $limit): int
    {
        $value = config("wms.rate_limits.{$limit}");

        return is_numeric($value) ? (int) $value : 60;
    }

    /** Identificador del usuario de la sesión, o null sin sesión. */
    private static function requester(Request $request): ?string
    {
        $id = $request->user()?->getAuthIdentifier();

        return is_int($id) || is_string($id) ? (string) $id : null;
    }
}
