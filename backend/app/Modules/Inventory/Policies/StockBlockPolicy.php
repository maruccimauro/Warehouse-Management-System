<?php

namespace App\Modules\Inventory\Policies;

use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use Illuminate\Auth\Access\Response;

/**
 * Bloqueo y liberación de stock (E3.08, E3.20): inventory.block y operar en
 * el depósito (REG-005). En los dos casos el depósito llega en el cuerpo y se
 * trata como en las operaciones manuales (InventoryOperationPolicy); un
 * bloqueo de otro depósito es un error de validación de su posición.
 */
final class StockBlockPolicy
{
    public function __construct(private readonly WarehouseAccess $access) {}

    public function create(User $user, ?int $warehouseId): Response
    {
        return $this->operate($user, $warehouseId);
    }

    public function release(User $user, ?int $warehouseId): Response
    {
        return $this->operate($user, $warehouseId);
    }

    /**
     * El depósito llega en el cuerpo: sin un identificador válido decide la
     * validación, como en las operaciones manuales.
     */
    private function operate(User $user, ?int $warehouseId): Response
    {
        $response = $this->access->authorizePermission($user, Permission::InventoryBlock);

        if ($response->denied() || $warehouseId === null || $this->access->canOperate($user, $warehouseId)) {
            return $response;
        }

        return Response::deny(__('identity.warehouse_not_assigned'), WarehouseAccess::NOT_ASSIGNED);
    }
}
