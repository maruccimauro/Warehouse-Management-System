<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\ReverseOperation;
use App\Modules\Inventory\Http\Requests\ReverseOperationRequest;
use App\Modules\Inventory\Http\Resources\InventoryOperationResource;
use App\Shared\Http\Idempotency\Idempotency;
use Illuminate\Http\JsonResponse;

/**
 * Reversión desde el libro (E3.09): POST /inventory/operations/{id}/reverse,
 * idempotente (ADR-007). Responde 201 con la operación reversal y sus líneas.
 */
final class OperationReversalController
{
    public function store(ReverseOperationRequest $request, ReverseOperation $reverseOperation): JsonResponse
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        $reversal = $reverseOperation(
            $request->operation(),
            $request->items(),
            $request->reason(),
            $user->id,
            Idempotency::keyOf($request),
        );

        return (new InventoryOperationResource($reversal->load(InventoryOperationResource::relations())))->response()->setStatusCode(201);
    }
}
