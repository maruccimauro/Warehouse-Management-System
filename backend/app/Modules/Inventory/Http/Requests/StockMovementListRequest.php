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
 * múltiple o código con criterio de selección, artículo (id o SKU),
 * ubicación (id o código), código de movimiento con criterio de selección,
 * usuario de la operación (id o código de usuario), operación y día del
 * movimiento. Cada línea suma el código del depósito, el nombre del artículo,
 * su unidad base, el texto del código de movimiento y el código del usuario,
 * para que la lista de movimientos (MB51) los muestre sin otra consulta.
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
            'warehouse_code' => FilterMode::Selection,
            'product_id' => FilterMode::In,
            'sku' => FilterMode::Selection,
            'location_id' => FilterMode::In,
            'location_code' => FilterMode::Selection,
            'movement_code' => FilterMode::Selection,
            'performed_by' => FilterMode::In,
            'username' => FilterMode::Selection,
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
            'username' => 'users.username',
            'warehouse_code' => 'warehouses.code',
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
     * Las tablas unidas sirven a los criterios y a las columnas de la lista;
     * el resto se carga con las relaciones de
     * StockMovementResource::listRelations().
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
            ->join('warehouses', 'warehouses.id', '=', 'stock_movements.warehouse_id')
            ->join('users', 'users.id', '=', 'inventory_operations.performed_by')
            ->join('units_of_measure', 'units_of_measure.id', '=', 'products.base_uom_id')
            ->select([
                'stock_movements.*',
                'warehouses.code as warehouse_code',
                'products.name as product_name',
                'units_of_measure.code as base_uom_code',
                'users.username as performed_by_username',
            ])
            ->with(StockMovementResource::listRelations());

        StockMovement::selectMovementName($query);

        return $this->cursorPaginate($query);
    }
}
