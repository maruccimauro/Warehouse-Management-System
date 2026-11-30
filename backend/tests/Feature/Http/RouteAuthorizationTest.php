<?php

use App\Shared\Http\Listing\ListRequest;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Http\UnguardedController;

/*
| Prueba de arquitectura de autorización (E8 S-11). Toda ruta con sesión
| (auth:sanctum) decide quién puede usarla: recibe un Form Request con su
| propio authorize(), o el método del controlador llama a Gate:: o a
| $this->authorize(), o figura en la lista de abajo con el motivo por el que
| su alcance ya lo da la sesión. Una ruta nueva sin ninguna de las tres
| cosas hace fallar la prueba, en vez de quedar abierta a todo usuario.
*/

/**
 * Rutas cuyo alcance lo da la sesión misma o un filtro por depósito visible,
 * por método y URI, con el motivo. Revisadas a mano el 30/11/2026 (S-11).
 *
 * @var array<string, string>
 */
const SESSION_SCOPED_ROUTES = [
    // Datos propios: operan sobre $request->user().
    'POST api/v1/auth/logout' => 'cierra la sesión propia',
    'GET api/v1/auth/me' => 'devuelve el usuario de la sesión',
    'PATCH api/v1/me' => 'preferencias propias',
    'GET api/v1/me/favorites' => 'favoritos propios',
    'PUT api/v1/me/favorites' => 'favoritos propios',
    'GET api/v1/me/parameters' => 'parámetros de usuario propios',
    'PUT api/v1/me/parameters' => 'parámetros de usuario propios',
    'PUT api/v1/me/password' => 'contraseña propia, con la actual',
    'GET api/v1/me/inbox' => 'bandeja propia (ownedBy)',
    'PATCH api/v1/me/inbox' => 'bandeja propia (ownedBy)',
    'GET api/v1/me/inbox/unread-count' => 'bandeja propia (ownedBy)',
    // Catálogo global: toda sesión lo consulta (CatalogPolicy::view).
    'GET api/v1/categories' => 'catálogo global',
    'GET api/v1/units' => 'catálogo global',
    'GET api/v1/products' => 'catálogo global',
    'GET api/v1/suppliers' => 'catálogo global',
    // Listados generales que filtran por los depósitos que el usuario consulta.
    'GET api/v1/warehouses' => 'visibleTo en WarehouseController',
    'GET api/v1/locations' => 'visibleTo en LocationSearchRequest',
    'GET api/v1/inventory/stocks' => 'visibleTo en StockListRequest',
    'GET api/v1/inventory/movements' => 'visibleTo en StockMovementListRequest',
    'GET api/v1/inventory/operations' => 'visibleTo en InventoryOperationListRequest',
    'GET api/v1/inventory/blocks' => 'restrictToVisible en StockBlockListRequest',
];

/**
 * Rutas con sesión que no deciden su autorización.
 *
 * @param  array<string, string>  $allowed
 * @return list<string>
 */
function unguardedRoutes(array $allowed): array
{
    $unguarded = [];

    /** @var RoutingRoute $route */
    foreach (Route::getRoutes() as $route) {
        if (! in_array('auth:sanctum', $route->gatherMiddleware(), true)) {
            continue;
        }

        foreach (array_diff($route->methods(), ['HEAD']) as $method) {
            $name = $method.' '.$route->uri();

            if (! isset($allowed[$name]) && ! routeAuthorizes($route)) {
                $unguarded[] = $name;
            }
        }
    }

    return $unguarded;
}

function routeAuthorizes(RoutingRoute $route): bool
{
    [$controller, $method] = array_pad(explode('@', $route->getActionName()), 2, '__invoke');

    if (! class_exists($controller) || ! method_exists($controller, $method)) {
        return false;
    }

    $action = new ReflectionMethod($controller, $method);

    foreach ($action->getParameters() as $parameter) {
        $type = $parameter->getType();

        // El authorize() de ListRequest devuelve true para todos: no cuenta.
        if ($type instanceof ReflectionNamedType && is_subclass_of($type->getName(), FormRequest::class) && method_exists($type->getName(), 'authorize')
            && (new ReflectionMethod($type->getName(), 'authorize'))->getDeclaringClass()->getName() !== ListRequest::class) {
            return true;
        }
    }

    $file = $action->getFileName();

    if ($file === false) {
        return false;
    }

    $lines = array_slice(file($file) ?: [], $action->getStartLine() - 1, $action->getEndLine() - $action->getStartLine() + 1);

    return preg_match('/Gate::|\$this->authorize\(/', implode('', $lines)) === 1;
}

it('requires every authenticated route to decide its authorization', function () {
    expect(unguardedRoutes(SESSION_SCOPED_ROUTES))->toBe([]);
});

it('keeps the session scoped list free of routes that no longer exist', function () {
    $existing = collect(Route::getRoutes()->getRoutes())
        ->flatMap(fn (RoutingRoute $route) => array_map(fn (string $method): string => $method.' '.$route->uri(), $route->methods()))
        ->all();

    expect(array_diff(array_keys(SESSION_SCOPED_ROUTES), $existing))->toBe([]);
});

it('reports a new authenticated route without authorization', function () {
    Route::middleware('auth:sanctum')->get('/api/v1/_test/unguarded', [UnguardedController::class, 'index']);
    Route::middleware('auth:sanctum')->get('/api/v1/_test/guarded', [UnguardedController::class, 'show']);

    expect(unguardedRoutes(SESSION_SCOPED_ROUTES))->toBe(['GET api/v1/_test/unguarded']);
});
