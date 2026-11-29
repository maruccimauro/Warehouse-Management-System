<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Http\Requests\Concerns\ReadsOperationBody;
use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use LogicException;

/**
 * POST /inventory/blocks (E3.08): una cantidad de una existencia, con motivo
 * de la lista cerrada. Con el motivo other, las notas son obligatorias
 * (REG-026). La ubicación se valida contra el depósito del cuerpo; la
 * existencia y su disponible los valida StockLedger bajo bloqueo.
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
            'product_id' => ['required', 'integer', 'min:1', Rule::exists('products', 'id')],
            'location_id' => ['required', 'integer', 'min:1', Rule::exists('locations', 'id')->where('warehouse_id', $this->warehouseId() ?? 0)],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason_code' => ['required', 'string', Rule::enum(StockBlockReason::class)],
            'notes' => [
                Rule::requiredIf($this->input('reason_code') === StockBlockReason::Other->value),
                'nullable',
                'string',
                'max:500',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['notes.required' => __('inventory.stock_block_notes_required')];
    }

    public function productId(): int
    {
        return $this->integer('product_id');
    }

    public function locationId(): int
    {
        return $this->integer('location_id');
    }

    public function quantity(): int
    {
        return $this->integer('quantity');
    }

    public function reason(): StockBlockReason
    {
        return $this->enum('reason_code', StockBlockReason::class) ?? throw new LogicException('El motivo se valida antes de leerlo.');
    }
}
