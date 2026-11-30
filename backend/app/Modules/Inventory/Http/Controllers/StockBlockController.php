<?php

namespace App\Modules\Inventory\Http\Controllers;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Http\Requests\BlockStockRequest;
use App\Modules\Inventory\Http\Requests\ReleaseStockBlocksRequest;
use App\Modules\Inventory\Http\Requests\StockBlockListRequest;
use App\Modules\Inventory\Http\Resources\StockBlockResource;
use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Bloqueo y liberación de stock (E3.08, E3.20): POST /inventory/blocks recibe
 * una o varias posiciones y responde 201 con los bloqueos creados, uno por
 * posición y en su orden. POST /inventory/blocks/release recibe una o varias
 * liberaciones y responde 200 con los bloqueos y sus cantidades actualizadas.
 * Los dos son todo o nada. Los dos son idempotentes (ADR-007). La lista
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
        $blocks = $blockStock((int) $request->warehouseId(), $request->items(), self::userId($request));
        $models = (new StockBlock)->newCollection($blocks)->load(StockBlockResource::relations());

        return StockBlockResource::collection($models)->response()->setStatusCode(201);
    }

    public function release(ReleaseStockBlocksRequest $request, UnblockStock $unblockStock): AnonymousResourceCollection
    {
        $blocks = $unblockStock((int) $request->warehouseId(), $request->items(), self::userId($request));

        return StockBlockResource::collection((new StockBlock)->newCollection($blocks)->load(StockBlockResource::relations()));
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
