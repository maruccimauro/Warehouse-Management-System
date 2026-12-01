<?php

namespace App\Modules\Inventory\Data;

use App\Modules\Inventory\Models\StockMovement;

/**
 * Línea original de una operación y la cantidad que se le revierte
 * (ADR-013). La arma OperationReversal: por posición para lo que se revierte
 * desde el libro, o línea a línea para las formas no pareadas de un documento
 * (un guardado sale una vez del origen y entra en varios destinos).
 */
final readonly class LineReversal
{
    public function __construct(
        public StockMovement $movement,
        public int $quantity,
    ) {}
}
