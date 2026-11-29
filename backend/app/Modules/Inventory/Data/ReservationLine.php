<?php

namespace App\Modules\Inventory\Data;

use App\Modules\Inventory\Enums\ReservationReference;

/**
 * Una reserva a crear sobre una existencia concreta (artículo y ubicación sin
 * lote), para el documento que la origina. La elección de la existencia (FIFO
 * de un pedido, origen de una solicitud de guardado) es del documento; el
 * motor solo valida y compromete.
 */
final readonly class ReservationLine
{
    public function __construct(
        public int $productId,
        public int $locationId,
        public int $quantity,
        public ReservationReference $referenceType,
        public int $referenceId,
    ) {}
}
