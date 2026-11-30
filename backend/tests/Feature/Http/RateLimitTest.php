<?php

use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Role;
use App\Shared\Http\Problems\ProblemDetails;
use Illuminate\Support\Str;

/*
| Límites de peticiones (E8 S-03): toda la API cuenta por usuario con sesión
| y, sin ella, por IP (en las rutas públicas: las protegidas responden 401
| antes de contar); las operaciones que contabilizan stock tienen además un
| límite propio por usuario. El exceso responde 429 TOO_MANY_REQUESTS con
| Retry-After. Las pruebas bajan los límites, holgados en phpunit.xml.
*/

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();
});

it('limits the api per authenticated user with problem details', function () {
    config(['wms.rate_limits.api_per_minute' => 2]);
    $user = userWithAccess(Role::Operator);

    $this->actingAs($user)->getJson('/api/v1/auth/me')->assertOk();
    $this->actingAs($user)->getJson('/api/v1/auth/me')->assertOk();

    $this->actingAs($user)->getJson('/api/v1/auth/me')
        ->assertStatus(429)
        ->assertHeader('Content-Type', ProblemDetails::CONTENT_TYPE)
        ->assertHeader('Retry-After')
        ->assertJsonPath('code', 'TOO_MANY_REQUESTS');
});

it('counts each user separately', function () {
    config(['wms.rate_limits.api_per_minute' => 1]);
    $first = userWithAccess(Role::Operator);
    $second = userWithAccess(Role::Operator);

    $this->actingAs($first)->getJson('/api/v1/auth/me')->assertOk();
    $this->actingAs($first)->getJson('/api/v1/auth/me')->assertStatus(429);

    $this->actingAs($second)->getJson('/api/v1/auth/me')->assertOk();
});

it('limits public routes by client ip', function () {
    config(['wms.rate_limits.guest_per_minute' => 1]);

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])->getJson('/api/v1/health')->assertOk();
    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9'])->getJson('/api/v1/health')->assertStatus(429);

    $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.10'])->getJson('/api/v1/health')->assertOk();
});

it('limits stock postings per user apart from the general limit', function () {
    config(['wms.rate_limits.stock_postings_per_minute' => 1]);
    $user = userWithAccess(Role::Supervisor);
    $post = fn () => $this->actingAs($user)->postJson('/api/v1/inventory/transfers', [], ['Idempotency-Key' => (string) Str::uuid()]);

    // El cuerpo vacío no pasa la validación, pero la petición cuenta.
    $post()->assertStatus(422);
    $post()->assertStatus(429)->assertJsonPath('code', 'TOO_MANY_REQUESTS');

    // Las consultas siguen con el límite general.
    $this->actingAs($user)->getJson('/api/v1/auth/me')->assertOk();
});
