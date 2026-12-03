<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Enums\StockAdjustmentItemStatus;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Inventory\Models\StockAdjustmentItem;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Auth\Access\Response;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/**
 * GET /inventory/adjustment-items (E3.24): posiciones de ajuste que pasaron
 * por aprobación, una fila por posición, para la lista de solicitudes de
 * ajuste (MB121). La paginación, el filtro por artículo y el de estado operan
 * sobre la fila que se ve, y un documento con varias posiciones no se corta de
 * forma arbitraria entre páginas.
 *
 * Solo pending, approved y rejected: una posición posted se contabilizó al
 * crear el documento sin pedir aprobación y no es una solicitud (D3 de E3.24);
 * se consulta en el documento. Sin filter[status], pending, que es la bandeja
 * del aprobador (índice stock_adjustment_items_pending_index); vacío, las tres.
 * El estado es un criterio de selección (incluir o excluir estados), como en
 * la pantalla de selección de MB121.
 *
 * Criterios: depósito (id o código), estado, artículo (id o SKU), solicitante
 * (id o código de usuario) y documento (id o número). Cada fila suma los datos
 * del documento, el código del depósito, el nombre y la unidad base del
 * artículo, los códigos de usuario del solicitante y de quien decidió, y el
 * disponible actual de la ubicación, para que el aprobador vea si una salida
 * todavía alcanza antes de decidirla.
 */
class StockAdjustmentItemListRequest extends ListRequest
{
    /** Estados de una posición que fue o es una solicitud. */
    public const REQUEST_STATUSES = [
        StockAdjustmentItemStatus::Pending,
        StockAdjustmentItemStatus::Approved,
        StockAdjustmentItemStatus::Rejected,
    ];

    public function authorize(): Response
    {
        return Gate::inspect('viewAny', StockAdjustment::class);
    }

    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'warehouse_code' => FilterMode::Selection,
            'status' => FilterMode::Selection,
            'product_id' => FilterMode::In,
            'sku' => FilterMode::Selection,
            'created_by' => FilterMode::In,
            'username' => FilterMode::Selection,
            'adjustment_id' => FilterMode::Exact,
            'adjustment_number' => FilterMode::Selection,
        ];
    }

    protected function columns(): array
    {
        return [
            'warehouse_id' => 'stock_adjustment_items.warehouse_id',
            'warehouse_code' => 'warehouses.code',
            'sku' => 'products.sku',
            'created_by' => 'stock_adjustments.created_by',
            'username' => 'creators.username',
            'adjustment_number' => 'stock_adjustments.number',
            'created_at' => 'stock_adjustments.created_at',
        ];
    }

    protected function sorts(): array
    {
        return ['created_at', 'adjustment_number'];
    }

    protected function defaultSort(): string
    {
        return '-adjustment_number';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'status' => [Rule::enum(StockAdjustmentItemStatus::class)->only(self::REQUEST_STATUSES)],
            'product_id' => ['integer', 'min:1'],
            'created_by' => ['integer', 'min:1'],
            'adjustment_id' => ['integer', 'min:1'],
            'adjustment_number' => ['integer', 'min:1'],
        ];
    }

    /**
     * Posiciones visibles para el usuario (REG-005), con los criterios de la
     * petición.
     *
     * @return LengthAwarePaginator<int, StockAdjustmentItem>
     */
    public function items(User $user): LengthAwarePaginator
    {
        $query = StockAdjustmentItem::query()
            ->visibleTo($user)
            ->join('stock_adjustments', 'stock_adjustments.id', '=', 'stock_adjustment_items.adjustment_id')
            ->join('warehouses', 'warehouses.id', '=', 'stock_adjustment_items.warehouse_id')
            ->join('products', 'products.id', '=', 'stock_adjustment_items.product_id')
            ->join('units_of_measure', 'units_of_measure.id', '=', 'products.base_uom_id')
            ->join('locations', 'locations.id', '=', 'stock_adjustment_items.location_id')
            ->join('users as creators', 'creators.id', '=', 'stock_adjustments.created_by')
            ->leftJoin('users as deciders', 'deciders.id', '=', 'stock_adjustment_items.decided_by')
            ->leftJoin('inventory_operations', 'inventory_operations.id', '=', 'stock_adjustment_items.operation_id')
            ->whereIn('stock_adjustment_items.status', array_map(fn (StockAdjustmentItemStatus $status): string => $status->value, self::REQUEST_STATUSES))
            ->select([
                'stock_adjustment_items.*',
                'stock_adjustments.number as adjustment_number',
                'stock_adjustments.direction as adjustment_direction',
                'stock_adjustments.reason_code as adjustment_reason_code',
                'stock_adjustments.notes as adjustment_notes',
                'stock_adjustments.created_by as created_by',
                'stock_adjustments.created_at as adjustment_created_at',
                'warehouses.code as warehouse_code',
                'products.sku as sku',
                'products.name as product_name',
                'units_of_measure.code as base_uom_code',
                'locations.code as location_code',
                'creators.username as created_by_username',
                'deciders.username as decided_by_username',
                'inventory_operations.number as operation_number',
            ])
            ->selectSub(
                DB::table('stocks')
                    ->selectRaw('COALESCE(SUM(quantity_on_hand - quantity_reserved - quantity_blocked), 0)')
                    ->whereColumn('stocks.product_id', 'stock_adjustment_items.product_id')
                    ->whereColumn('stocks.location_id', 'stock_adjustment_items.location_id'),
                'quantity_available',
            );

        if (! $this->has('filter.status')) {
            $query->where('stock_adjustment_items.status', StockAdjustmentItemStatus::Pending->value);
        }

        // El desempate por id del paginador deja las posiciones de un mismo
        // documento en el orden en que se crearon, que es el de su número.
        return $this->paginate($query);
    }
}
