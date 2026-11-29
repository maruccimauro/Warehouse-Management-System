<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Data\ReservationLine;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\LocationBlocked;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Models\StockReservation;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Reserva stock de existencias concretas para un documento (E3.07, INV-005):
 * la línea de un pedido en almacenamiento o en PACKING (E5) y el origen de una
 * solicitud de guardado (DM-16, E4). Sin endpoint ni pantalla: la invocan las
 * Actions de esos documentos, que eligen las existencias (FIFO del pedido) y
 * bloquean antes su propio documento (nivel 1 de ADR-003).
 *
 * Todas las líneas se reservan juntas o ninguna. La reserva no mueve stock:
 * no genera operación ni movimientos, solo compromete quantity_reserved, que
 * un retiro sin reserva ya no puede tomar. Equivale a la asignación de stock
 * de un pedido de SAP (reserva de material ligada a la posición).
 */
final class ReserveStock
{
    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @param  list<ReservationLine>  $lines
     * @return Collection<int, StockReservation> En el orden de las líneas
     *
     * @throws WarehouseInactive
     * @throws LocationBlocked
     * @throws ReservedStockNotAvailable
     * @throws InsufficientStock
     */
    public function __invoke(int $warehouseId, array $lines, int $createdBy): Collection
    {
        return DB::transaction(
            fn (): Collection => $this->ledger->reserve($warehouseId, $lines, $createdBy),
            attempts: 3,
        );
    }
}
