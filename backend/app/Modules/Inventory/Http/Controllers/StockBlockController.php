<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Http\Requests\BlockStockRequest;
use App\Modules\Inventory\Http\Requests\ReleaseStockBlockRequest;
use App\Modules\Inventory\Http\Requests\StockBlockListRequest;
use App\Modules\Inventory\Http\Resources\StockBlockResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Bloqueo y liberación de stock (E3.08): POST /inventory/blocks responde 201
 * con el bloqueo y POST /inventory/blocks/{id}/release, 200 con el bloqueo y
 * sus cantidades actualizadas. Los dos son idempotentes (ADR-007). La lista
 * (E3.12), GET /inventory/blocks, no exige permiso propio: alcanza con el
 * alcance de consulta (REG-005).
 */
final class StockBlockController
{
    public function index(StockBlockListRequest $request): AnonymousResourceCollection
    {
        return StockBlockResource::collection($request->blocks(self::user($request)));
    }

    public function store(BlockStockRequest $request, BlockStock $blockStock): JsonResponse
    {
        $block = $blockStock(
            (int) $request->warehouseId(),
            $request->productId(),
            $request->locationId(),
            $request->quantity(),
            $request->reason(),
            $request->notes(),
            self::userId($request),
        );

        return (new StockBlockResource($block->load(StockBlockResource::relations())))->response()->setStatusCode(201);
    }

    public function release(ReleaseStockBlockRequest $request, UnblockStock $unblockStock): StockBlockResource
    {
        $block = $unblockStock($request->block(), $request->quantity(), self::userId($request));

        return new StockBlockResource($block->load(StockBlockResource::relations()));
    }

    private static function userId(Request $request): int
    {
        return self::user($request)->id;
    }

    private static function user(Request $request): User
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        return $user;
    }
}
