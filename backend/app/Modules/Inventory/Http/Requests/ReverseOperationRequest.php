<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Data\ReversalItem;
use App\Modules\Inventory\Http\Requests\Concerns\ReadsOperationBody;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Services\StockLedger;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Validator;

/**
 * POST /inventory/operations/{operation}/reverse (E3.09): el motivo es
 * obligatorio; las posiciones son opcionales (sin ellas se revierte el saldo
 * de todas) y cada una lleva su cantidad o ninguna (su saldo). Que la posición
 * exista en la operación y no se repita se valida acá; el saldo, en
 * ReverseOperation y en el trigger.
 */
class ReverseOperationRequest extends FormRequest
{
    use ReadsOperationBody;

    public function authorize(): Response
    {
        return Gate::inspect('reverse', $this->operation());
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'notes' => ['required', 'string', 'max:500'],
            'items' => ['sometimes', 'list', 'min:1', 'max:'.StockLedger::MAX_ITEM_NUMBER],
            'items.*' => ['required', 'array:item_number,quantity'],
            'items.*.item_number' => ['required', 'integer', 'min:1', 'max:'.StockLedger::MAX_ITEM_NUMBER],
            'items.*.quantity' => ['sometimes', 'nullable', 'integer', 'min:1'],
        ];
    }

    /**
     * @return list<callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty() || ! $this->has('items')) {
                    return;
                }

                $existing = $this->operation()->movements()->distinct()->pluck('item_number')->map(fn (mixed $item): int => is_numeric($item) ? (int) $item : 0)->all();
                $seen = [];

                foreach ($this->items() ?? [] as $index => $item) {
                    if (! in_array($item->itemNumber, $existing, true)) {
                        $validator->errors()->add("items.{$index}.item_number", __('inventory.reversal_item_not_in_operation', ['item' => StockLedger::formatItemNumber($item->itemNumber)]));
                    } elseif (isset($seen[$item->itemNumber])) {
                        $validator->errors()->add("items.{$index}.item_number", __('inventory.reversal_item_repeated', ['item' => StockLedger::formatItemNumber($item->itemNumber)]));
                    }

                    $seen[$item->itemNumber] = true;
                }
            },
        ];
    }

    public function operation(): InventoryOperation
    {
        /** @var InventoryOperation $operation la ruta la resuelve por id */
        $operation = $this->route('operation');

        return $operation;
    }

    /**
     * Posiciones pedidas, o null para revertir el saldo de todas.
     *
     * @return list<ReversalItem>|null
     */
    public function items(): ?array
    {
        if (! $this->has('items')) {
            return null;
        }

        /** @var list<array{item_number: int|string, quantity?: int|string|null}> $items */
        $items = $this->input('items');

        return array_map(fn (array $item): ReversalItem => new ReversalItem(
            (int) $item['item_number'],
            isset($item['quantity']) ? (int) $item['quantity'] : null,
        ), $items);
    }

    /**
     * Motivo ya validado; nunca vacío.
     */
    public function reason(): string
    {
        return (string) $this->notes();
    }
}
