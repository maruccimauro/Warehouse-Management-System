<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Models\Stock;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * GET /inventory/stocks (E3.12): existencias de los depósitos visibles
 * (REG-005), con físico, reservado, bloqueado y disponible, para la lista de
 * stock (E3.15). Criterios: depósito (ids como selección múltiple o código con
 * criterio de selección), artículo (id, SKU con criterio de selección o código
 * de barras exacto), ubicación (id o código con criterio de selección), zona
 * (ids o código con criterio de selección, que abarca la zona de ese código en
 * cada depósito) y categoría. Un depósito fuera del
 * alcance de consulta no devuelve nada, como uno sin stock.
 *
 * Por defecto lista solo las existencias con físico: una fila que quedó en
 * cero sigue en la tabla porque el libro la referencia, pero no es stock.
 * filter[include_empty]=1 las incluye.
 */
class StockListRequest extends ListRequest
{
    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'warehouse_code' => FilterMode::Selection,
            'product_id' => FilterMode::In,
            'sku' => FilterMode::Selection,
            'barcode' => FilterMode::Exact,
            'location_id' => FilterMode::In,
            'location_code' => FilterMode::Selection,
            'zone_id' => FilterMode::In,
            'zone_code' => FilterMode::Selection,
            'category_id' => FilterMode::In,
            'include_empty' => FilterMode::Custom,
        ];
    }

    protected function columns(): array
    {
        return [
            'sku' => 'products.sku',
            'barcode' => 'products.barcode',
            'location_code' => 'locations.code',
            'zone_id' => 'locations.zone_id',
            'zone_code' => 'zones.code',
            'category_id' => 'products.category_id',
            'warehouse_code' => 'warehouses.code',
        ];
    }

    protected function sorts(): array
    {
        return ['sku', 'location_code', 'zone_code', 'warehouse_code', 'quantity_on_hand', 'last_movement_at'];
    }

    protected function defaultSort(): string
    {
        return 'sku';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'product_id' => ['integer', 'min:1'],
            'location_id' => ['integer', 'min:1'],
            'zone_id' => ['integer', 'min:1'],
            'category_id' => ['integer', 'min:1'],
            'include_empty' => ['boolean'],
        ];
    }

    /**
     * @return LengthAwarePaginator<int, Stock>
     */
    public function stocks(User $user): LengthAwarePaginator
    {
        $query = Stock::query()
            ->visibleTo($user)
            ->join('warehouses', 'warehouses.id', '=', 'stocks.warehouse_id')
            ->join('products', 'products.id', '=', 'stocks.product_id')
            ->join('units_of_measure', 'units_of_measure.id', '=', 'products.base_uom_id')
            ->join('locations', 'locations.id', '=', 'stocks.location_id')
            ->join('zones', 'zones.id', '=', 'locations.zone_id')
            ->select([
                'stocks.*',
                'warehouses.code as warehouse_code',
                'products.sku',
                'products.name as product_name',
                'units_of_measure.code as base_uom_code',
                'locations.code as location_code',
                'locations.zone_id',
                'zones.code as zone_code',
            ]);

        if (! $this->boolean('filter.include_empty')) {
            $query->where('stocks.quantity_on_hand', '>', 0);
        }

        return $this->paginate($query);
    }

    /**
     * include_empty no restringe: lo aplica stocks() al no incluirlo.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     */
    protected function applyCustomFilter(Builder $query, string $field, mixed $value): void {}
}
