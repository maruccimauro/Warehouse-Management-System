<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Http\Requests\StockListRequest;
use App\Modules\Inventory\Http\Resources\StockResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Lista de stock (E3.12): GET /inventory/stocks. No exige permiso propio:
 * alcanza con la sesión y el alcance de consulta por depósito (REG-005).
 */
final class StockController
{
    public function index(StockListRequest $request): AnonymousResourceCollection
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        return StockResource::collection($request->stocks($user));
    }
}
