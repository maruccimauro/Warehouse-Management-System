<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Http\Resources\StockMovementResource;
use App\Modules\Inventory\Models\StockMovement;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Contracts\Pagination\CursorPaginator;

/**
 * GET /inventory/movements (E3.12, D5 del plan de E3): líneas del libro de
 * los depósitos visibles (REG-005), sin permiso propio, para la lista de
 * movimientos (E3.16). Pagina por cursor sobre (created_at, id), sin total,
 * porque el libro crece sin límite. Criterios: depósito como selección
 * múltiple, artículo (id o SKU), ubicación (id o código), código de
 * movimiento, usuario de la operación, operación y día del movimiento.
 */
class StockMovementListRequest extends ListRequest
{
    protected function usesCursor(): bool
    {
        return true;
    }

    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'product_id' => FilterMode::In,
            'sku' => FilterMode::Selection,
            'location_id' => FilterMode::In,
            'location_code' => FilterMode::Selection,
            'movement_code' => FilterMode::In,
            'performed_by' => FilterMode::In,
            'operation_id' => FilterMode::Exact,
            'created_at' => FilterMode::Selection,
        ];
    }

    protected function columns(): array
    {
        return [
            'sku' => 'products.sku',
            'location_code' => 'locations.code',
            'performed_by' => 'inventory_operations.performed_by',
        ];
    }

    protected function sorts(): array
    {
        return ['created_at'];
    }

    protected function defaultSort(): string
    {
        return '-created_at';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'product_id' => ['integer', 'min:1'],
            'location_id' => ['integer', 'min:1'],
            'movement_code' => ['integer', 'between:100,999'],
            'performed_by' => ['integer', 'min:1'],
            'operation_id' => ['integer', 'min:1'],
        ];
    }

    protected function dateFilters(): array
    {
        return ['created_at'];
    }

    /**
     * Las tablas unidas sirven a los criterios; lo que se muestra de ellas se
     * carga con las relaciones de StockMovementResource::listRelations().
     *
     * @return CursorPaginator<int, StockMovement>
     */
    public function movements(User $user): CursorPaginator
    {
        $query = StockMovement::query()
            ->visibleTo($user)
            ->join('inventory_operations', 'inventory_operations.id', '=', 'stock_movements.operation_id')
            ->join('products', 'products.id', '=', 'stock_movements.product_id')
            ->join('locations', 'locations.id', '=', 'stock_movements.location_id')
            ->select('stock_movements.*')
            ->with(StockMovementResource::listRelations());

        return $this->cursorPaginate($query);
    }
}
