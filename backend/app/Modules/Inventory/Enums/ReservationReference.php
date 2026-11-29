<?php

namespace App\Modules\Inventory\Enums;

/**
 * Documento que origina una reserva de stock; coincide con
 * stock_reservations_reference_type_check. La línea de pedido reserva en
 * almacenamiento y en PACKING (E5); la solicitud de guardado compromete el
 * stock de su origen (DM-16, E4).
 */
enum ReservationReference: string
{
    case CustomerOrderItem = 'customer_order_item';
    case PutawayTask = 'putaway_task';
}
