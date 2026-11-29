<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Http\Requests\InventoryOperationListRequest;
use App\Modules\Inventory\Http\Resources\InventoryOperationResource;
use App\Modules\Inventory\Models\InventoryOperation;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/**
 * Consulta de operaciones del libro (E3.12): GET /inventory/operations, las
 * cabeceras sin líneas, y GET /inventory/operations/{id}, con las líneas, lo
 * revertido y el neto de cada una, el documento origen y las reversiones. Sin
 * permiso propio: alcanza con el alcance de consulta (REG-005).
 */
final class InventoryOperationController
{
    public function index(InventoryOperationListRequest $request): AnonymousResourceCollection
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        return InventoryOperationResource::collection($request->operations($user));
    }

    public function show(InventoryOperation $operation): InventoryOperationResource
    {
        Gate::authorize('view', $operation);

        return new InventoryOperationResource($operation->load(InventoryOperationResource::detailRelations($operation)));
    }
}
