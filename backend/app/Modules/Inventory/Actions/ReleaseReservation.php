<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Libera reservas activas enteras (E3.07, DM-12): la cancelación de un pedido,
 * su liberación manual, el faltante de picking y el reemplazo de una reserva
 * por su saldo al revertir un pick o una solicitud de guardado. Sin endpoint
 * ni pantalla: la invocan las Actions de E4 y E5 con las reservas de su
 * documento, bloqueado antes (nivel 1 de ADR-003).
 *
 * Todas las reservas se liberan juntas o ninguna. Lo liberado vuelve al
 * disponible de la existencia; la reserva queda released con su hora y la
 * auditoría guarda quién la liberó.
 */
final class ReleaseReservation
{
    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @param  list<int>  $reservationIds
     * @return Collection<int, StockReservation> Ordenadas por id
     *
     * @throws WarehouseInactive
     */
    public function __invoke(array $reservationIds): Collection
    {
        return DB::transaction(
            fn (): Collection => $this->ledger->release($reservationIds),
            attempts: 3,
        );
    }
}
