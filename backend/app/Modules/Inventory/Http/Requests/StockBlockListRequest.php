<?php

namespace App\Modules\Inventory\Http\Requests;

use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Enums\StockBlockStatus;
use App\Modules\Inventory\Http\Resources\StockBlockResource;
use App\Modules\Inventory\Models\StockBlock;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/**
 * GET /inventory/blocks (E3.12): bloqueos de stock de los depósitos visibles
 * (REG-005), sin permiso propio, para elegir qué liberar en la pantalla de
 * bloquear o desbloquear stock (E3.20). Criterios: existencia, depósito como
 * selección múltiple, artículo, ubicación, motivo y estado. Sin
 * filter[status] lista los activos, que son los que comprometen stock;
 * filter[status] vacío no restringe, como todo criterio vacío.
 */
class StockBlockListRequest extends ListRequest
{
    protected function filters(): array
    {
        return [
            'stock_id' => FilterMode::Exact,
            'warehouse_id' => FilterMode::In,
            'product_id' => FilterMode::In,
            'location_id' => FilterMode::In,
            'reason_code' => FilterMode::In,
            'status' => FilterMode::In,
        ];
    }

    protected function columns(): array
    {
        return [
            'warehouse_id' => 'stocks.warehouse_id',
            'product_id' => 'stocks.product_id',
            'location_id' => 'stocks.location_id',
        ];
    }

    protected function sorts(): array
    {
        return ['id', 'created_at'];
    }

    protected function defaultSort(): string
    {
        return 'id';
    }

    protected function filterValueRules(): array
    {
        return [
            'stock_id' => ['integer', 'min:1'],
            'warehouse_id' => ['integer', 'min:1'],
            'product_id' => ['integer', 'min:1'],
            'location_id' => ['integer', 'min:1'],
            'reason_code' => [Rule::enum(StockBlockReason::class)],
            'status' => [Rule::enum(StockBlockStatus::class)],
        ];
    }

    /**
     * @return LengthAwarePaginator<int, StockBlock>
     */
    public function blocks(User $user): LengthAwarePaginator
    {
        $query = StockBlock::query()
            ->join('stocks', 'stocks.id', '=', 'stock_blocks.stock_id')
            ->select('stock_blocks.*')
            ->with(StockBlockResource::relations());

        app(WarehouseAccess::class)->restrictToVisible($query, $user, 'stocks.warehouse_id');

        if (! $this->has('filter.status')) {
            $query->where('stock_blocks.status', StockBlockStatus::Active->value);
        }

        return $this->paginate($query);
    }
}
