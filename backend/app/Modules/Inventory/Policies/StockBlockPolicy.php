<?php

namespace App\Modules\Inventory\Policies;

use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Models\StockBlock;
use Illuminate\Auth\Access\Response;

/**
 * Bloqueo y liberación de stock (E3.08): inventory.block y operar en el
 * depósito (REG-005). Al bloquear, el depósito llega en el cuerpo y se trata
 * como en las operaciones manuales (InventoryOperationPolicy); al liberar es
 * el de la existencia del bloqueo: fuera del alcance de consulta responde 404,
 * y visible sin operación o sin el permiso, 403.
 */
final class StockBlockPolicy
{
    public function __construct(private readonly WarehouseAccess $access) {}

    public function create(User $user, ?int $warehouseId): Response
    {
        $response = $this->access->authorizePermission($user, Permission::InventoryBlock);

        if ($response->denied() || $warehouseId === null || $this->access->canOperate($user, $warehouseId)) {
            return $response;
        }

        return Response::deny(__('identity.warehouse_not_assigned'), WarehouseAccess::NOT_ASSIGNED);
    }

    public function release(User $user, StockBlock $block): Response
    {
        return $this->access->authorizeOperation($user, (int) $block->stock?->warehouse_id, Permission::InventoryBlock);
    }
}
