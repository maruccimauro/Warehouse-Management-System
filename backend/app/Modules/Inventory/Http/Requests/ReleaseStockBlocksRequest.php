<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Actions\UnblockStock;
use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Http\Requests\Concerns\ReadsOperationBody;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Services\StockLedger;
use Illuminate\Auth\Access\Response;
use Illuminate\Database\Query\Builder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/**
 * POST /inventory/blocks/release (E3.20): una o varias posiciones de un
 * depósito, cada una con un bloqueo y la cantidad a liberar; sin cantidad se
 * libera lo que le queda. Un bloqueo de otro depósito es un error de su
 * campo, y cada bloqueo va en una sola posición. Que la cantidad no supere el
 * saldo y que el bloqueo siga activo lo valida StockLedger bajo bloqueo
 * (REG-026).
 */
class ReleaseStockBlocksRequest extends FormRequest
{
    use ReadsOperationBody;

    public function authorize(): Response
    {
        return Gate::inspect('release', [StockBlock::class, $this->warehouseId()]);
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        $warehouseId = $this->warehouseId() ?? 0;
        $block = Rule::exists('stock_blocks', 'id')->where(fn (Builder $query) => $query->whereIn(
            'stock_id',
            fn (Builder $stocks) => $stocks->select('id')->from('stocks')->where('warehouse_id', $warehouseId),
        ));

        return [
            'warehouse_id' => ['required', 'integer', 'min:1', Rule::exists('warehouses', 'id')],
            'items' => ['required', 'list', 'min:1', 'max:'.UnblockStock::MAX_ITEMS],
            'items.*' => ['required', 'array:block_id,quantity'],
            'items.*.block_id' => ['required', 'integer', 'min:1', $block],
            'items.*.quantity' => ['sometimes', 'nullable', 'integer', 'min:1'],
        ];
    }

    /**
     * Cada bloqueo se libera en una sola posición.
     *
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $seen = [];

                foreach ($this->items() as $index => $item) {
                    if (isset($seen[$item->blockId])) {
                        $validator->errors()->add("items.{$index}.block_id", __('inventory.duplicate_block_in_items', [
                            'item' => StockLedger::formatItemNumber(StockLedger::itemNumber($index)),
                            'other' => StockLedger::formatItemNumber(StockLedger::itemNumber($seen[$item->blockId])),
                        ]));

                        return;
                    }

                    $seen[$item->blockId] = $index;
                }
            },
        ];
    }

    /**
     * @return list<ReleaseItem>
     */
    public function items(): array
    {
        /** @var list<array{block_id: int|string, quantity?: int|string|null}> $items */
        $items = $this->input('items');

        return array_map(fn (array $item): ReleaseItem => new ReleaseItem(
            (int) $item['block_id'],
            isset($item['quantity']) && $item['quantity'] !== '' ? (int) $item['quantity'] : null,
        ), $items);
    }
}
