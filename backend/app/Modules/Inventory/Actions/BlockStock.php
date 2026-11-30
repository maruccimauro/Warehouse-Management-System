<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Data\BlockItem;
use App\Modules\Inventory\Exceptions\InsufficientStock;
use App\Modules\Inventory\Exceptions\ReservedStockNotAvailable;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Bloqueo de stock (E3.08, E3.20, REG-026): pone en cuarentena cantidades de
 * una o varias existencias de un depósito, cada una con su motivo de la lista
 * cerrada, sin moverlas. Cada posición queda como un bloqueo propio. Es
 * distinto de bloquear la ubicación: la ubicación sigue operando y el resto de
 * su stock se mueve con normalidad. Lo bloqueado no se retira ni se reserva
 * hasta que se libera. Equivale al paso de stock libre a bloqueado de SAP
 * (344) con varias posiciones, sin tipos de stock ni movimiento en el libro
 * (DM-09). Todo o nada: si una posición falla, no se bloquea ninguna.
 */
final class BlockStock
{
    /** Posiciones que admite un bloqueo, como los documentos de stock. */
    public const MAX_ITEMS = 100;

    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @param  list<BlockItem>  $items
     * @return list<StockBlock>
     *
     * @throws WarehouseInactive
     * @throws ReservedStockNotAvailable
     * @throws InsufficientStock
     */
    public function __invoke(int $warehouseId, array $items, int $createdBy): array
    {
        if ($items === [] || count($items) > self::MAX_ITEMS) {
            throw new LogicException('Un bloqueo tiene entre 1 y '.self::MAX_ITEMS.' posiciones.');
        }

        return DB::transaction(fn (): array => $this->ledger->block($warehouseId, $items, $createdBy), attempts: 3);
    }
}
