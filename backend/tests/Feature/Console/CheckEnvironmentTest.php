<?php

/*
| Salvaguarda de producción (E8 S-05): wms:check-environment termina con
| error si la configuración de producción es insegura y solo advierte lo que
| no expone datos. Fuera de producción no controla nada.
*/

/**
 * Configuración de producción correcta; cada prueba rompe una parte.
 */
function secureProduction(): void
{
    config([
        'app.env' => 'production',
        'app.debug' => false,
        'app.key' => 'base64:'.base64_encode(str_repeat('k', 32)),
        'app.url' => 'https://wms.example.test',
        'session.secure' => true,
        'session.encrypt' => true,
        'trustedproxy.proxies' => '172.18.0.0/16',
        'logging.default' => 'stack',
        'logging.channels.stack.channels' => ['single'],
        'logging.channels.single.level' => 'warning',
        'wms.api_docs.enabled' => false,
    ]);
}

it('does not check outside production', function () {
    config(['app.env' => 'local', 'app.debug' => true]);

    $this->artisan('wms:check-environment')->assertSuccessful();
});

it('accepts a secure production configuration', function () {
    secureProduction();

    $this->artisan('wms:check-environment')
        ->expectsOutput('La configuración de producción es segura.')
        ->assertSuccessful();
});

it('fails in production with an insecure setting', function (array $insecure, string $variable) {
    secureProduction();
    config($insecure);

    $this->artisan('wms:check-environment')
        ->expectsOutputToContain($variable)
        ->assertFailed();
})->with([
    'debug activo' => [['app.debug' => true], 'APP_DEBUG'],
    'sin clave' => [['app.key' => ''], 'APP_KEY'],
    'url sin https' => [['app.url' => 'http://wms.example.test'], 'APP_URL'],
    'cookie sin secure' => [['session.secure' => false], 'SESSION_SECURE_COOKIE'],
    'cualquier proxy' => [['trustedproxy.proxies' => '*'], 'TRUSTED_PROXIES'],
]);

it('only warns about settings that do not expose data', function () {
    secureProduction();
    config(['logging.channels.single.level' => 'debug', 'session.encrypt' => false, 'wms.api_docs.enabled' => true]);

    $this->artisan('wms:check-environment')
        ->expectsOutputToContain('LOG_LEVEL')
        ->expectsOutputToContain('SESSION_ENCRYPT')
        ->expectsOutputToContain('WMS_API_DOCS_ENABLED')
        ->assertSuccessful();
});
