<?php

namespace App\Modules\Warehouse\Exceptions;

use App\Modules\Warehouse\Models\Location;
use App\Shared\Exceptions\DomainException;

/**
 * Desactivación de una ubicación que todavía tiene stock físico (REG-027). Es
 * 409, como WAREHOUSE_NOT_EMPTY: el pedido es válido, pero choca con el
 * contenido actual de la ubicación.
 */
final class LocationNotEmpty extends DomainException
{
    public function __construct(Location $location)
    {
        parent::__construct(
            detail: self::text('warehouse.location_not_empty.detail', ['code' => $location->code]),
            context: ['location_id' => $location->id],
        );
    }

    public function errorCode(): string
    {
        return 'LOCATION_NOT_EMPTY';
    }

    public function title(): string
    {
        return self::text('warehouse.location_not_empty.title');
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
