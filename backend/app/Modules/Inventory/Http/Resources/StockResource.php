<?php

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\Stock;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Existencia de la lista de stock (E3.12): las cantidades física, reservada,
 * bloqueada y disponible, con los códigos de depósito, artículo, unidad base,
 * ubicación y zona que la consulta trae unidos.
 *
 * @property Stock $resource
 */
class StockResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $stock = $this->resource;

        return [
            'id' => $stock->id,
            'warehouse_id' => $stock->warehouse_id,
            'warehouse_code' => self::text($stock->getAttribute('warehouse_code')),
            'product_id' => $stock->product_id,
            'sku' => self::text($stock->getAttribute('sku')),
            'product_name' => self::text($stock->getAttribute('product_name')),
            'base_uom_code' => self::text($stock->getAttribute('base_uom_code')),
            'location_id' => $stock->location_id,
            'location_code' => self::text($stock->getAttribute('location_code')),
            'zone_id' => is_numeric($zone = $stock->getAttribute('zone_id')) ? (int) $zone : null,
            'zone_code' => self::text($stock->getAttribute('zone_code')),
            'quantity_on_hand' => $stock->quantity_on_hand,
            'quantity_reserved' => $stock->quantity_reserved,
            'quantity_blocked' => $stock->quantity_blocked,
            'quantity_available' => $stock->quantity_available,
            'last_movement_at' => $stock->last_movement_at?->toJSON(),
        ];
    }

    private static function text(mixed $value): ?string
    {
        return is_string($value) ? $value : null;
    }
}
