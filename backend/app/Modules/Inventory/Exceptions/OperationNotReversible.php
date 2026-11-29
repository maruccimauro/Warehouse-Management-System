<?php

namespace App\Modules\Inventory\Exceptions;

use App\Modules\Inventory\Exceptions\Concerns\TranslatesText;
use App\Modules\Inventory\Models\InventoryOperation;
use App\Shared\Exceptions\DomainException;

/**
 * La operación no se revierte desde el libro (REG-012, E3.09): la de un
 * documento (recepción, guardado, pick, despacho, inventario físico) se
 * revierte desde su documento, que corrige sus cantidades; una reversión no se
 * revierte; y un ajuste que consumió una reserva corrige el pedido al
 * revertirse, lo que llega con los pedidos.
 */
final class OperationNotReversible extends DomainException
{
    use TranslatesText;

    public function __construct(InventoryOperation $operation)
    {
        parent::__construct(
            detail: self::text('inventory.operation_not_reversible.detail', ['number' => $operation->formattedNumber()]),
            context: ['operation_id' => $operation->id, 'type' => $operation->type->value],
        );
    }

    public function errorCode(): string
    {
        return 'OPERATION_NOT_REVERSIBLE';
    }

    public function title(): string
    {
        return self::text('inventory.operation_not_reversible.title');
    }

    public function status(): int
    {
        return 409;
    }
}
