<?php

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Bloqueo de stock con su existencia (depósito, artículo y ubicación) y las
 * cantidades bloqueada, liberada y pendiente (E3.08).
 *
 * @property StockBlock $resource
 */
class StockBlockResource extends JsonResource
{
    /**
     * @return list<string>
     */
    public static function relations(): array
    {
        return ['stock.product:id,sku', 'stock.location:id,code'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $stock = $this->resource->stock;

        return [
            'id' => $this->resource->id,
            'stock_id' => $this->resource->stock_id,
            'warehouse_id' => $stock?->warehouse_id,
            'product_id' => $stock?->product_id,
            'sku' => $stock?->product?->sku,
            'location_id' => $stock?->location_id,
            'location_code' => $stock?->location?->code,
            'quantity' => $this->resource->quantity,
            'quantity_released' => $this->resource->quantity_released,
            'quantity_remaining' => $this->resource->quantity_remaining,
            'reason_code' => $this->resource->reason_code->value,
            'notes' => $this->resource->notes,
            'status' => $this->resource->status->value,
            'created_by' => $this->resource->created_by,
            'created_at' => $this->resource->created_at->toJSON(),
            'released_by' => $this->resource->released_by,
            'released_at' => $this->resource->released_at?->toJSON(),
        ];
    }
}
