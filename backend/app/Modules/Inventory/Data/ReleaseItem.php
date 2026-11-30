<?php

namespace App\Modules\Inventory\Data;

/**
 * Posición de un desbloqueo de stock (E3.20): el bloqueo y la cantidad a
 * liberar; sin cantidad se libera lo que le queda.
 */
final readonly class ReleaseItem
{
    public function __construct(
        public int $blockId,
        public ?int $quantity = null,
    ) {}
}
