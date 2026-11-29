<?php

namespace App\Modules\Warehouse\Exceptions;

use App\Modules\Warehouse\Models\Warehouse;
use App\Shared\Exceptions\DomainException;

/**
 * Desactivación de un depósito que todavía tiene stock físico (REG-015). Es
 * 409, como INVALID_STATE_TRANSITION: el pedido es válido, pero choca con el
 * estado actual del depósito. E4 a E6 suman los documentos abiertos con el
 * mismo código.
 */
final class WarehouseNotEmpty extends DomainException
{
    public function __construct(Warehouse $warehouse)
    {
        parent::__construct(
            detail: self::text('warehouse.warehouse_not_empty.detail', ['code' => $warehouse->code]),
            context: ['warehouse_id' => $warehouse->id],
        );
    }

    public function errorCode(): string
    {
        return 'WAREHOUSE_NOT_EMPTY';
    }

    public function title(): string
    {
        return self::text('warehouse.warehouse_not_empty.title');
    }

    public function status(): int
    {
        return 409;
    }

    /**
     * @param  array<string, string>  $replace
     */
    private static function text(string $key, array $replace = []): string
    {
        $text = __($key, $replace);

        return is_string($text) ? $text : $key;
    }
}
