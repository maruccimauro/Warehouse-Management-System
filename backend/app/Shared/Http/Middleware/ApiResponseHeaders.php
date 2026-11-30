<?php

namespace App\Shared\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Cabeceras de seguridad de las respuestas de la API (E8 S-04, parte que no
 * depende del despliegue):
 *
 * - Cache-Control: no-store. Las respuestas llevan stock, usuarios y
 *   auditoría de una sesión: ni el navegador ni un proxy intermedio las
 *   guardan, y el botón Atrás no muestra datos de otra sesión.
 * - X-Content-Type-Options: nosniff. El navegador respeta el Content-Type
 *   declarado (JSON o Problem Details) y no interpreta una respuesta como
 *   HTML o script.
 *
 * Es middleware global para que también las lleven los errores que se
 * producen antes de llegar a la ruta (404, 401, 419). La CSP y HSTS van en el
 * servidor web al desplegar.
 */
final class ApiResponseHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        if ($request->is('api/*')) {
            $response->headers->set('Cache-Control', 'no-store');
            $response->headers->set('X-Content-Type-Options', 'nosniff');
        }

        return $response;
    }
}
