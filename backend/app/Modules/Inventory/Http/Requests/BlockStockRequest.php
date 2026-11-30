<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Actions\BlockStock;
use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Http\Requests\Concerns\ReadsOperationBody;
use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * POST /inventory/blocks (E3.08, E3.20): una o varias posiciones de un
 * depósito, cada una con artículo, ubicación, cantidad, motivo de la lista
 * cerrada y notas. Con el motivo other, las notas de la posición son
 * obligatorias (REG-026). Las ubicaciones se validan contra el depósito del
 * cuerpo; la existencia y su disponible los valida StockLedger bajo bloqueo.
 * Una misma existencia puede aparecer en varias posiciones (por ejemplo, con
 * motivos distintos).
 */
class BlockStockRequest extends FormRequest
{
    use ReadsOperationBody;

    public function authorize(): Response
    {
        return Gate::inspect('create', [StockBlock::class, $this->warehouseId()]);
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'warehouse_id' => ['required', 'integer', 'min:1', Rule::exists('warehouses', 'id')],
            'items' => ['required', 'list', 'min:1', 'max:'.BlockStock::MAX_ITEMS],
            'items.*' => ['required', 'array:product_id,location_id,quantity,reason_code,notes'],
            'items.*.product_id' => ['required', 'integer', 'min:1', Rule::exists('products', 'id')],
            'items.*.location_id' => ['required', 'integer', 'min:1', Rule::exists('locations', 'id')->where('warehouse_id', $this->warehouseId() ?? 0)],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
            'items.*.reason_code' => ['required', 'string', Rule::enum(StockBlockReason::class)],
            'items.*.notes' => ['required_if:items.*.reason_code,'.StockBlockReason::Other->value, 'nullable', 'string', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['items.*.notes.required_if' => __('inventory.stock_block_notes_required')];
    }

    /**
     * @return list<BlockItem>
     */
    public function items(): array
    {
        /** @var list<array{product_id: int|string, location_id: int|string, quantity: int|string, reason_code: string, notes?: string|null}> $items */
        $items = $this->validated('items');

        return array_map(fn (array $item): BlockItem => new BlockItem(
            (int) $item['product_id'],
            (int) $item['location_id'],
            (int) $item['quantity'],
            StockBlockReason::from($item['reason_code']),
            is_string($item['notes'] ?? null) && trim($item['notes']) !== '' ? trim($item['notes']) : null,
        ), $items);
    }
}
