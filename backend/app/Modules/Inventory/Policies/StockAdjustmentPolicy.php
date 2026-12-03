<?php

namespace App\Modules\Inventory\Policies;

use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Models\StockAdjustment;
use Illuminate\Auth\Access\Response;

/**
 * Consulta y decisión de documentos de ajuste (E3.23, D13 del plan de E3).
 * Consulta cualquier usuario con sesión, dentro de su alcance de consulta
 * (REG-005): quien ajustó sigue el estado de su solicitud y quien aprueba ve
 * la bandeja (A11 de E3.24). Decidir posiciones exige inventory.adjust.approve
 * y operar en el depósito del documento: un documento no visible responde 404
 * y uno visible sin operación o sin el permiso, 403. Que el creador no decida
 * lo suyo es una regla de negocio con código propio y la aplica la Action.
 */
final class StockAdjustmentPolicy
{
    public function __construct(private readonly WarehouseAccess $access) {}

    /**
     * Los listados restringen las filas con el scope visibleTo.
     */
    public function viewAny(User $user): Response
    {
        return Response::allow();
    }

    public function view(User $user, StockAdjustment $adjustment): Response
    {
        return $this->access->authorizeView($user, $adjustment->warehouse_id);
    }

    public function decide(User $user, StockAdjustment $adjustment): Response
    {
        return $this->access->authorizeOperation($user, $adjustment->warehouse_id, Permission::InventoryAdjustApprove);
    }
}
