<?php

namespace App\Modules\Audit\Http\Requests;

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Identity\Models\User;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Auth\Access\Response;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\Gate;

/**
 * GET /audit-logs (E3.22, D2 y D3 de E3.11): registros de auditoría con
 * audit.view, dentro del alcance de AuditLog::visibleTo. Pagina por cursor
 * sobre (occurred_at, id), del más nuevo al más viejo y sin total, porque la
 * tabla crece sin límite. Criterios: depósito (id o código), usuario (id o
 * código), acción y tipo de entidad con criterio de selección (user.* son
 * las acciones sobre usuarios), operación y día del registro. Cada registro
 * suma el código del depósito, el del usuario y el número de la operación,
 * con uniones externas porque los tres pueden faltar.
 */
class AuditLogListRequest extends ListRequest
{
    public function authorize(): Response
    {
        return Gate::inspect('viewAny', AuditLog::class);
    }

    protected function usesCursor(): bool
    {
        return true;
    }

    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'warehouse_code' => FilterMode::Selection,
            'user_id' => FilterMode::In,
            'username' => FilterMode::Selection,
            'action' => FilterMode::Selection,
            'auditable_type' => FilterMode::Selection,
            'operation_id' => FilterMode::Exact,
            'occurred_at' => FilterMode::Selection,
        ];
    }

    protected function columns(): array
    {
        return [
            'warehouse_code' => 'warehouses.code',
            'username' => 'users.username',
        ];
    }

    protected function sorts(): array
    {
        return ['occurred_at'];
    }

    protected function defaultSort(): string
    {
        return '-occurred_at';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'user_id' => ['integer', 'min:1'],
            'operation_id' => ['integer', 'min:1'],
        ];
    }

    protected function dateFilters(): array
    {
        return ['occurred_at'];
    }

    /**
     * @return CursorPaginator<int, AuditLog>
     */
    public function logs(User $user): CursorPaginator
    {
        $query = AuditLog::query()
            ->visibleTo($user)
            ->leftJoin('warehouses', 'warehouses.id', '=', 'audit_logs.warehouse_id')
            ->leftJoin('users', 'users.id', '=', 'audit_logs.user_id')
            ->leftJoin('inventory_operations', 'inventory_operations.id', '=', 'audit_logs.operation_id')
            ->select([
                'audit_logs.*',
                'warehouses.code as warehouse_code',
                'users.username as username',
                'inventory_operations.number as operation_number',
            ])
            ->with('auditable');

        return $this->cursorPaginate($query);
    }
}
