<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Enums\OperationType;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/**
 * GET /inventory/operations (E3.12): cabeceras del libro de los depósitos
 * visibles (REG-005), sin permiso propio. Criterios: depósito como selección
 * múltiple, tipo, número (entero, sin ceros a la izquierda) y fecha de la
 * operación con criterio de selección por día, usuario y operación revertida
 * (las reversiones de una operación). Pagina por página: el volumen de
 * cabeceras es acotado frente al de líneas, que pagina por cursor.
 */
class InventoryOperationListRequest extends ListRequest
{
    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'type' => FilterMode::In,
            'number' => FilterMode::Selection,
            'performed_at' => FilterMode::Selection,
            'performed_by' => FilterMode::In,
            'reverses_operation_id' => FilterMode::Exact,
        ];
    }

    protected function sorts(): array
    {
        return ['number', 'performed_at'];
    }

    protected function defaultSort(): string
    {
        return '-number';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'type' => [Rule::enum(OperationType::class)],
            'number' => ['integer', 'min:1'],
            'performed_by' => ['integer', 'min:1'],
            'reverses_operation_id' => ['integer', 'min:1'],
        ];
    }

    protected function dateFilters(): array
    {
        return ['performed_at'];
    }

    /**
     * @return LengthAwarePaginator<int, InventoryOperation>
     */
    public function operations(User $user): LengthAwarePaginator
    {
        return $this->paginate(InventoryOperation::query()->visibleTo($user));
    }
}
