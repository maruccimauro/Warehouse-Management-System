<?php

use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Role;

/*
| Cabeceras de seguridad de la API (E8 S-04, parte previa al despliegue): las
| respuestas no se guardan en caché y declaran su tipo de contenido, también
| las de error que se producen antes de llegar a la ruta.
*/

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();
});

it('marks an authenticated response as not cacheable and not sniffable', function () {
    $this->actingAs(userWithAccess(Role::Operator))->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertHeader('X-Content-Type-Options', 'nosniff');
});

it('adds the headers to errors raised before the route', function (string $uri, int $status) {
    $this->getJson($uri)
        ->assertStatus($status)
        ->assertHeader('Cache-Control', 'no-store, private')
        ->assertHeader('X-Content-Type-Options', 'nosniff');
})->with([
    'sin sesión' => ['/api/v1/auth/me', 401],
    'ruta inexistente' => ['/api/v1/no-existe', 404],
]);
