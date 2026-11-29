<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Liberación parcial de bloqueos de stock (E3.08, 29/11/2026): como el paso
 * de stock bloqueado a libre de SAP (344), se libera cualquier cantidad hasta
 * agotar el bloqueo, en una o varias veces. quantity_released acumula lo
 * liberado; el bloqueo pasa a released cuando no le queda nada, y released_by
 * y released_at registran esa última liberación (cada una queda auditada).
 * Lo bloqueado de una existencia es la suma de quantity - quantity_released
 * de sus bloqueos activos.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE stock_blocks ADD COLUMN quantity_released BIGINT NOT NULL DEFAULT 0');
        DB::statement('ALTER TABLE stock_blocks ADD CONSTRAINT stock_blocks_quantity_released_check CHECK (quantity_released >= 0 AND quantity_released <= quantity)');
        DB::statement("ALTER TABLE stock_blocks ADD CONSTRAINT stock_blocks_released_quantity_check CHECK ((status = 'released') = (quantity_released = quantity))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE stock_blocks DROP CONSTRAINT stock_blocks_released_quantity_check');
        DB::statement('ALTER TABLE stock_blocks DROP CONSTRAINT stock_blocks_quantity_released_check');
        DB::statement('ALTER TABLE stock_blocks DROP COLUMN quantity_released');
    }
};
