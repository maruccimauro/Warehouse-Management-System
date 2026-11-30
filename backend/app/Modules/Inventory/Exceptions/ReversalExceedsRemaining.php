<?php

namespace App\Modules\Inventory\Exceptions;

use App\Modules\Inventory\Exceptions\Concerns\TranslatesText;
use App\Modules\Inventory\Services\StockLedger;
use App\Shared\Exceptions\DomainException;
use Throwable;

/**
 * La reversión de una línea supera lo que queda sin revertir (REG-012,
 * ADR-013). ReverseOperation la valida por posición antes de contabilizar e
 * informa la posición y su saldo; el trigger stock_movements_validate_reversal
 * es la garantía, porque bloquea la línea original: dos reversiones
 * concurrentes se serializan y la segunda ve lo que revirtió la primera.
 * DatabaseErrorTranslator la traduce por el mensaje del trigger, sin posición.
 */
final class ReversalExceedsRemaining extends DomainException
{
    use TranslatesText;

    public function __construct(?Throwable $previous = null, ?int $item = null, ?int $remaining = null, ?int $requested = null)
    {
        parent::__construct(
            detail: $item === null
                ? self::text('inventory.reversal_exceeds_remaining.detail')
                : self::text('inventory.reversal_exceeds_remaining.item_detail', ['item' => StockLedger::formatItemNumber($item), 'remaining' => (int) $remaining, 'requested' => (int) $requested]),
            context: $item === null ? [] : ['item' => $item, 'quantity_remaining' => $remaining, 'requested' => $requested],
            previous: $previous,
        );
    }

    public function errorCode(): string
    {
        return 'REVERSAL_EXCEEDS_REMAINING';
    }

    public function title(): string
    {
        return self::text('inventory.reversal_exceeds_remaining.title');
    }
}
