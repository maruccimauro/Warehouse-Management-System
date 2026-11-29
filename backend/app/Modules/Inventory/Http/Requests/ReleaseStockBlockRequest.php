<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

/**
 * POST /inventory/blocks/{block}/release (E3.08): la cantidad a liberar; sin
 * cantidad se libera lo que le queda al bloqueo. Que no supere el saldo lo
 * valida StockLedger bajo bloqueo (REG-026).
 */
class ReleaseStockBlockRequest extends FormRequest
{
    public function authorize(): Response
    {
        return Gate::inspect('release', $this->block());
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'quantity' => ['sometimes', 'nullable', 'integer', 'min:1'],
        ];
    }

    public function block(): StockBlock
    {
        /** @var StockBlock $block la ruta lo resuelve por id */
        $block = $this->route('block');

        return $block->loadMissing('stock');
    }

    public function quantity(): ?int
    {
        return $this->filled('quantity') ? $this->integer('quantity') : null;
    }
}
