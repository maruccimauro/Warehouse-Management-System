<?php

namespace App\Modules\Inventory\Data;

/**
 * Una existencia cuyas cantidades no coinciden con lo que las respalda
 * (E3.13): el físico con la suma del libro, lo reservado con las reservas
 * activas y lo bloqueado con el saldo de los bloqueos activos.
 */
final readonly class StockDiscrepancy
{
    public function __construct(
        public int $stockId,
        public string $warehouseCode,
        public string $locationCode,
        public string $sku,
        public int $onHand,
        public int $ledgerOnHand,
        public int $reserved,
        public int $activeReserved,
        public int $blocked,
        public int $activeBlocked,
    ) {}
}
