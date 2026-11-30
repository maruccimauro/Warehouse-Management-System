<?php

namespace Tests\Fixtures\Http;

use Illuminate\Support\Facades\Gate;

/**
 * Controlador de RouteAuthorizationTest: index no decide su autorización y
 * show sí, con Gate::.
 */
final class UnguardedController
{
    /**
     * @return array<string, bool>
     */
    public function index(): array
    {
        return ['open' => true];
    }

    /**
     * @return array<string, bool>
     */
    public function show(): array
    {
        Gate::authorize('viewAny', self::class);

        return ['open' => false];
    }
}
