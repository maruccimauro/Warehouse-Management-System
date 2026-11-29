<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Http\Requests\StockMovementListRequest;
use App\Modules\Inventory\Http\Resources\StockMovementResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Lista de movimientos del libro (E3.12): GET /inventory/movements, paginada
 * por cursor. Sin permiso propio: alcanza con el alcance de consulta
 * (REG-005).
 */
final class StockMovementController
{
    public function index(StockMovementListRequest $request): AnonymousResourceCollection
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        return StockMovementResource::collection($request->movements($user));
    }
}
