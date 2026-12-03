<?php

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\StockAdjustmentItem;
use App\Shared\Numbering\InternalNumber;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/**
 * Fila de la lista de solicitudes de ajuste (GET /inventory/adjustment-items):
 * una posición con los datos de su documento y las columnas de presentación
 * que selecciona StockAdjustmentItemListRequest.
 *
 * @property StockAdjustmentItem $resource
 */
class StockAdjustmentItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $item = $this->resource;

        return [
            'adjustment_id' => $item->adjustment_id,
            'adjustment_number' => InternalNumber::format(self::int($item->getAttribute('adjustment_number'))),
            'direction' => $item->getAttribute('adjustment_direction'),
            'reason_code' => $item->getAttribute('adjustment_reason_code'),
            'notes' => $item->getAttribute('adjustment_notes'),
            'created_by' => self::int($item->getAttribute('created_by')),
            'created_by_username' => $item->getAttribute('created_by_username'),
            'created_at' => Carbon::parse(self::string($item->getAttribute('adjustment_created_at')))->toJSON(),
            'warehouse_id' => $item->warehouse_id,
            'warehouse_code' => $item->getAttribute('warehouse_code'),
            'item_number' => $item->item_number,
            'product_id' => $item->product_id,
            'sku' => $item->getAttribute('sku'),
            'product_name' => $item->getAttribute('product_name'),
            'base_uom_code' => $item->getAttribute('base_uom_code'),
            'location_id' => $item->location_id,
            'location_code' => $item->getAttribute('location_code'),
            'quantity' => $item->quantity,
            'quantity_available' => self::int($item->getAttribute('quantity_available')),
            'approval_threshold' => $item->approval_threshold,
            'status' => $item->status->value,
            'operation_id' => $item->operation_id,
            'operation_number' => $item->getAttribute('operation_number') === null ? null : InternalNumber::format(self::int($item->getAttribute('operation_number'))),
            'decided_by' => $item->decided_by,
            'decided_by_username' => $item->getAttribute('decided_by_username'),
            'decided_at' => $item->decided_at?->toJSON(),
            'decision_notes' => $item->decision_notes,
        ];
    }

    private static function int(mixed $value): int
    {
        return is_numeric($value) ? (int) $value : 0;
    }

    private static function string(mixed $value): string
    {
        return is_string($value) ? $value : '';
    }
}
