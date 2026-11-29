<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
| Proxies de confianza (E8 S-01): la IP del cliente sale de X-Forwarded-For
| solo cuando la petición llega desde un proxy de TRUSTED_PROXIES
| (config/trustedproxy.php). Sin proxies configurados, o desde otro origen,
| la cabecera se ignora y la IP es REMOTE_ADDR.
*/

beforeEach(function () {
    Route::get('/_test/client', fn (Request $request) => [
        'ip' => $request->ip(),
        'secure' => $request->secure(),
    ]);
});

const FORWARDED_HEADERS = ['X-Forwarded-For' => '203.0.113.7', 'X-Forwarded-Proto' => 'https'];

it('ignores forwarded headers when no proxy is trusted', function () {
    config(['trustedproxy.proxies' => null]);

    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.5'])
        ->getJson('/_test/client', FORWARDED_HEADERS)
        ->assertOk()
        ->assertExactJson(['ip' => '172.18.0.5', 'secure' => false]);
});

it('takes the client ip and scheme from a trusted proxy', function () {
    config(['trustedproxy.proxies' => '10.0.0.1,172.18.0.0/16']);

    $this->withServerVariables(['REMOTE_ADDR' => '172.18.0.5'])
        ->getJson('/_test/client', FORWARDED_HEADERS)
        ->assertOk()
        ->assertExactJson(['ip' => '203.0.113.7', 'secure' => true]);
});

it('ignores forwarded headers from an address that is not a trusted proxy', function () {
    config(['trustedproxy.proxies' => '172.18.0.0/16']);

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])
        ->getJson('/_test/client', FORWARDED_HEADERS)
        ->assertOk()
        ->assertExactJson(['ip' => '198.51.100.9', 'secure' => false]);
});

it('does not trust any proxy by default', function () {
    expect(config('trustedproxy.proxies'))->toBeNull();
});
