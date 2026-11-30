<?php

namespace App\Modules\Inventory\Exceptions;

use App\Modules\Inventory\Exceptions\Concerns\TranslatesText;
use App\Modules\Inventory\Models\StockBlock;
use App\Shared\Exceptions\DomainException;

/**
 * La liberación pide más de lo que el bloqueo tiene sin liberar (REG-026,
 * E3.08). StockLedger lo valida con el bloqueo tomado con FOR UPDATE, de modo
 * que dos liberaciones parciales simultáneas no sumen más que el bloqueo.
 */
final class StockBlockReleaseExceedsRemaining extends DomainException
{
    use TranslatesText;

    public function __construct(StockBlock $block, int $requested, ?int $item = null)
    {
        parent::__construct(
            detail: self::text('inventory.stock_block_release_exceeds_remaining.detail', [
                'block' => $block->id,
                'remaining' => $block->quantity_remaining,
                'requested' => $requested,
            ]),
            context: [
                ...($item === null ? [] : ['item' => $item]),
                'block_id' => $block->id,
                'requested' => $requested,
                'quantity' => $block->quantity,
                'quantity_released' => $block->quantity_released,
                'quantity_remaining' => $block->quantity_remaining,
            ],
        );
    }

    public function errorCode(): string
    {
        return 'STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING';
    }

    public function title(): string
    {
        return self::text('inventory.stock_block_release_exceeds_remaining.title');
    }
}
