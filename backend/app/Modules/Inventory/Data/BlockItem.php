<?php

namespace App\Modules\Inventory\Data;

use App\Modules\Inventory\Enums\StockBlockReason;

/**
 * Posición de un bloqueo de stock (E3.20): una cantidad de una existencia con
 * su motivo y sus notas. Cada posición se graba como un bloqueo propio; el
 * motivo se guarda completo en cada una aunque la pantalla lo proponga desde
 * la cabecera (regla de diseño de pantallas, punto 1).
 */
final readonly class BlockItem
{
    public function __construct(
        public int $productId,
        public int $locationId,
        public int $quantity,
        public StockBlockReason $reason,
        public ?string $notes = null,
    ) {}
}
