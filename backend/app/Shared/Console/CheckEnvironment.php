<?php

namespace App\Shared\Console;

use Illuminate\Console\Command;

/**
 * Salvaguarda de la configuración de producción (E8 S-05): con APP_ENV
 * production, termina con error si la configuración expone datos o debilita
 * la sesión, para que el arranque se detenga antes de servir peticiones. Las
 * advertencias no detienen el arranque. En los demás entornos no controla
 * nada: la plantilla .env.example es de desarrollo a propósito.
 */
final class CheckEnvironment extends Command
{
    protected $signature = 'wms:check-environment';

    protected $description = 'Verifica que la configuración de producción no sea insegura.';

    public function handle(): int
    {
        $environment = self::text(config('app.env'));

        if ($environment !== 'production') {
            $this->info("Entorno {$environment}: la configuración de producción no se controla.");

            return self::SUCCESS;
        }

        foreach ($this->warnings() as $warning) {
            $this->warn("Advertencia: {$warning}");
        }

        $errors = $this->errors();

        foreach ($errors as $error) {
            $this->error("Error: {$error}");
        }

        if ($errors !== []) {
            $this->error('La configuración de producción es insegura: corrija las variables indicadas antes de arrancar.');

            return self::FAILURE;
        }

        $this->info('La configuración de producción es segura.');

        return self::SUCCESS;
    }

    /**
     * @return list<string>
     */
    private function errors(): array
    {
        $errors = [];

        if (config('app.debug') === true) {
            $errors[] = 'APP_DEBUG está activo: las respuestas de error exponen trazas, consultas y configuración.';
        }

        if (! is_string(config('app.key')) || config('app.key') === '') {
            $errors[] = 'APP_KEY está vacía: no se pueden cifrar las cookies ni la sesión.';
        }

        if (! str_starts_with(self::text(config('app.url')), 'https://')) {
            $errors[] = 'APP_URL no usa https: los enlaces y las redirecciones saldrían sin cifrar.';
        }

        if (config('session.secure') !== true) {
            $errors[] = 'SESSION_SECURE_COOKIE no está activo: la cookie de sesión viajaría también por http.';
        }

        if (config('trustedproxy.proxies') === '*') {
            $errors[] = 'TRUSTED_PROXIES es *: cualquier cliente podría falsificar su IP con X-Forwarded-For. Indique las subredes de los proxies.';
        }

        return $errors;
    }

    /**
     * @return list<string>
     */
    private function warnings(): array
    {
        $warnings = [];

        if (in_array('debug', $this->logLevels(), true)) {
            $warnings[] = 'LOG_LEVEL es debug: los registros crecen rápido y pueden guardar datos de las peticiones.';
        }

        if (config('session.encrypt') !== true) {
            $warnings[] = 'SESSION_ENCRYPT no está activo: el contenido de la sesión queda sin cifrar en la base.';
        }

        if (config('wms.api_docs.enabled') === true) {
            $warnings[] = 'WMS_API_DOCS_ENABLED está activo: en producción se ignora y /api/docs no se publica.';
        }

        return $warnings;
    }

    /**
     * Niveles de los canales que usa el registro: el predeterminado o, si es
     * un stack, los que lo forman.
     *
     * @return list<mixed>
     */
    private function logLevels(): array
    {
        $default = self::text(config('logging.default'));
        $channels = config("logging.channels.{$default}.driver") === 'stack'
            ? (array) config("logging.channels.{$default}.channels", [])
            : [$default];

        return array_values(array_map(fn (mixed $channel): mixed => config('logging.channels.'.(is_string($channel) ? $channel : '').'.level'), $channels));
    }

    private static function text(mixed $value): string
    {
        return is_string($value) ? $value : '';
    }
}
