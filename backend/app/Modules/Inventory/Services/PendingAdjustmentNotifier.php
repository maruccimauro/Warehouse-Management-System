<?php

namespace App\Modules\Inventory\Services;

use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\WarehouseAccess;
use App\Modules\Identity\Models\User;
use App\Modules\Inbox\Contracts\Inbox;
use App\Modules\Inventory\Models\StockAdjustment;
use App\Modules\Warehouse\Models\Warehouse;

/**
 * Aviso de posiciones de ajuste pendientes (D16.12, E3.24): un documento con
 * posiciones que superan el umbral deja un aviso en la bandeja de cada usuario
 * activo que puede aprobarlas, es decir, con inventory.adjust.approve y que
 * opera en el depósito del documento. El creador no lo recibe porque no puede
 * decidir su propio ajuste (SELF_APPROVAL_NOT_ALLOWED). Corre en la
 * transacción del ajuste: si se revierte, el aviso no queda.
 */
final class PendingAdjustmentNotifier
{
    public const MESSAGE_TYPE = 'inventory.adjustment_pending_approval';

    public function __construct(
        private readonly Inbox $inbox,
        private readonly WarehouseAccess $access,
    ) {}

    public function notify(StockAdjustment $adjustment, int $pendingItems): void
    {
        if ($pendingItems === 0) {
            return;
        }

        $approvers = User::query()
            ->where('is_active', true)
            ->whereKeyNot($adjustment->created_by)
            ->permission(Permission::InventoryAdjustApprove->value)
            ->get()
            ->filter(fn (User $user): bool => $this->access->canOperate($user, $adjustment->warehouse_id))
            ->map(fn (User $user): int => $user->id)
            ->values()
            ->all();

        if ($approvers === []) {
            return;
        }

        $warehouse = Warehouse::query()->whereKey($adjustment->warehouse_id)->value('code');

        $this->inbox->send(array_values($approvers), self::MESSAGE_TYPE, [
            'number' => $adjustment->formattedNumber(),
            'warehouse' => is_string($warehouse) ? $warehouse : null,
            'items' => $pendingItems,
        ], $adjustment);
    }
}
