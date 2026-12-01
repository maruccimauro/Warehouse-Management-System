<?php

namespace App\Modules\Audit\Policies;

use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Lista de auditoría (SCU3, E3.22) con audit.view. Qué registros ve cada
 * usuario lo resuelve el scope AuditLog::visibleTo.
 */
final class AuditLogPolicy
{
    public function __construct(private readonly WarehouseAccess $access) {}

    public function viewAny(User $actor): Response
    {
        return $this->access->authorizePermission($actor, Permission::AuditView);
    }
}
