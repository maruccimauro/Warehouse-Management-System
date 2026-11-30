<?php

namespace App\Modules\Inventory\Exceptions;

use App\Modules\Inventory\Exceptions\Concerns\TranslatesText;
use App\Modules\Inventory\Models\StockBlock;
use App\Shared\Exceptions\DomainException;

/**
 * Se pidió liberar un bloqueo de stock que ya está liberado por completo
 * (REG-026, E3.08): otro usuario liberó el saldo antes. StockLedger lo valida
 * con el bloqueo tomado con FOR UPDATE.
 */
final class StockBlockNotActive extends DomainException
{
    use TranslatesText;

    public function __construct(StockBlock $block, ?int $item = null)
    {
        parent::__construct(
            detail: self::text('inventory.stock_block_not_active.detail', ['block' => $block->id]),
            context: [...($item === null ? [] : ['item' => $item]), 'block_id' => $block->id, 'status' => $block->status->value],
        );
    }

    public function errorCode(): string
    {
        return 'STOCK_BLOCK_NOT_ACTIVE';
    }

    public function title(): string
    {
        return self::text('inventory.stock_block_not_active.title');
    }

    public function status(): int
    {
        return 409;
    }
}
