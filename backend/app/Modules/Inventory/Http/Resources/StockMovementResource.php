<?php

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\StockMovement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Http\Resources\MissingValue;

/**
 * Línea del libro. sku y location_code salen de las relaciones cuando están
 * cargadas, para que la pantalla muestre la posición sin otra consulta. En el
 * detalle de una operación (withSum de reversals) suma lo revertido y el neto,
 * en unidades: original 10, revertido 10, neto 0. En la lista de movimientos
 * (listRelations) suma el número, el tipo y el usuario de su operación. Las
 * columnas que la consulta agrega (código del depósito, nombre del artículo,
 * unidad base, código del usuario, texto del movimiento) salen solo cuando
 * la consulta las selecciona.
 *
 * @property StockMovement $resource
 */
class StockMovementResource extends JsonResource
{
    /**
     * Relaciones de la lista de movimientos (GET /inventory/movements).
     *
     * @return list<string>
     */
    public static function listRelations(): array
    {
        return ['product:id,sku', 'location:id,code', 'operation:id,number,type,performed_by'];
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $operation = $this->resource->relationLoaded('operation') ? $this->resource->operation : null;

        return [
            'id' => $this->resource->id,
            'operation_id' => $this->resource->operation_id,
            'operation_number' => $this->when($operation !== null, fn (): ?string => $operation?->formattedNumber()),
            'operation_type' => $this->when($operation !== null, fn (): ?string => $operation?->type->value),
            'performed_by' => $this->when($operation !== null, fn (): ?int => $operation?->performed_by),
            'performed_by_username' => $this->whenHas('performed_by_username'),
            'warehouse_id' => $this->resource->warehouse_id,
            'warehouse_code' => $this->whenHas('warehouse_code'),
            'item_number' => $this->resource->item_number,
            'product_id' => $this->resource->product_id,
            'sku' => $this->resource->relationLoaded('product') ? $this->resource->product?->sku : null,
            // En la lista sale de la consulta; en el detalle, del artículo cargado con su nombre.
            'product_name' => $this->whenHas('product_name', fn (mixed $name): mixed => $name, fn (): mixed => $this->loadedProductName()),
            'base_uom_code' => $this->whenHas('base_uom_code'),
            'location_id' => $this->resource->location_id,
            'location_code' => $this->resource->relationLoaded('location') ? $this->resource->location?->code : null,
            'movement_code' => $this->resource->movement_code,
            'movement_name' => $this->whenHas('movement_name'),
            'direction' => $this->resource->direction->value,
            'delta' => $this->resource->delta,
            'balance_after' => $this->resource->balance_after,
            'reservation_id' => $this->resource->reservation_id,
            'reverses_movement_id' => $this->resource->reverses_movement_id,
            'created_at' => $this->resource->created_at->toJSON(),
            'quantity_reversed' => $this->whenHas('reversals_sum_delta', fn (): int => $this->reversed()),
            'quantity_net' => $this->whenHas('reversals_sum_delta', fn (): int => abs($this->resource->delta) - $this->reversed()),
        ];
    }

    private function loadedProductName(): mixed
    {
        $product = $this->resource->relationLoaded('product') ? $this->resource->product : null;

        return $product !== null && $product->hasAttribute('name') ? $product->name : new MissingValue;
    }

    private function reversed(): int
    {
        $sum = $this->resource->getAttribute('reversals_sum_delta');

        return abs(is_numeric($sum) ? (int) $sum : 0);
    }
}
