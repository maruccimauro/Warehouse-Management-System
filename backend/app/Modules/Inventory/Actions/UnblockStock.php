<?php

namespace App\Modules\Inventory\Actions;

use App\Modules\Inventory\Data\ReleaseItem;
use App\Modules\Inventory\Exceptions\StockBlockNotActive;
use App\Modules\Inventory\Exceptions\StockBlockReleaseExceedsRemaining;
use App\Modules\Inventory\Models\StockBlock;
use App\Modules\Inventory\Services\StockLedger;
use App\Modules\Warehouse\Exceptions\WarehouseInactive;
use Illuminate\Support\Facades\DB;
use LogicException;

/**
 * Liberación de bloqueos de stock (E3.08, E3.20, REG-026): devuelve al
 * disponible la cantidad indicada de cada bloqueo, o lo que le queda si no se
 * indica. Un bloqueo se libera en una o varias veces hasta agotarlo, como el
 * paso de stock bloqueado a libre de SAP (343) con varias posiciones. Todo o
 * nada: si una posición falla, no se libera ninguna. Lo que pase con lo que
 * sigue bloqueado (por ejemplo, darlo de baja por daño) es otra operación.
 */
final class UnblockStock
{
    /** Posiciones que admite un desbloqueo, como los documentos de stock. */
    public const MAX_ITEMS = 100;

    public function __construct(private readonly StockLedger $ledger) {}

    /**
     * @param  list<ReleaseItem>  $items
     * @return list<StockBlock>
     *
     * @throws WarehouseInactive
     * @throws StockBlockNotActive
     * @throws StockBlockReleaseExceedsRemaining
     */
    public function __invoke(int $warehouseId, array $items, int $releasedBy): array
    {
        if ($items === [] || count($items) > self::MAX_ITEMS) {
            throw new LogicException('Un desbloqueo tiene entre 1 y '.self::MAX_ITEMS.' posiciones.');
        }

        return DB::transaction(fn (): array => $this->ledger->unblock($warehouseId, $items, $releasedBy), attempts: 3);
    }
}
