<?php

namespace App\Modules\Inventory\Data;

/**
 * Posición de una operación a revertir y la cantidad; sin cantidad se revierte
 * su saldo (ADR-013). En una transferencia, la posición revierte juntas la
 * salida y la entrada.
 */
final readonly class ReversalItem
{
    public function __construct(
        public int $itemNumber,
        public ?int $quantity = null,
    ) {}
}
