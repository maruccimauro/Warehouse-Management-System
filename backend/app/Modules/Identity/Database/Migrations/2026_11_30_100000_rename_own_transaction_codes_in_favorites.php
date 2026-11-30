<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Esquema de códigos de las transacciones propias de ADR-016 (enmienda del
 * 30/11/2026): el rango ZW pasa al prefijo de la familia de la carpeta del
 * menú (LS100, MB100, MM100, XK100) y las acciones individuales de usuarios
 * a variantes con guion de SU01 (SU01-1). Los favoritos guardados se renombran
 * y el CHECK admite la variante con guion, igual que el campo de comando.
 */
return new class extends Migration
{
    /** @var array<string, string> */
    private const RENAMES = [
        'ZW01' => 'LS100', 'ZW11' => 'LS101', 'ZW12' => 'LS102', 'ZW13' => 'LS103',
        'ZW02' => 'LS110', 'ZW21' => 'LS111', 'ZW22' => 'LS112', 'ZW23' => 'LS113',
        'ZW05' => 'LS120',
        'ZW04' => 'MB100', 'ZW42' => 'MB102', 'ZW43' => 'MB103',
        'ZW35' => 'MB110', 'ZW36' => 'MB112', 'ZW37' => 'MB113',
        'ZW06' => 'XK100', 'ZW61' => 'XK101', 'ZW62' => 'XK102', 'ZW63' => 'XK103',
        'ZW07' => 'MM100', 'ZW71' => 'MM101', 'ZW72' => 'MM102', 'ZW73' => 'MM103',
        'ZW08' => 'MM110', 'ZW81' => 'MM111', 'ZW82' => 'MM112', 'ZW83' => 'MM113',
        'ZW91' => 'SU01-1', 'ZW92' => 'SU01-2', 'ZW93' => 'SU01-50',
    ];

    private const PATTERN = '^([A-Z][A-Z0-9_]{1,19}|[A-Z][A-Z0-9_]{1,16}-[0-9]{1,2})$';

    private const PREVIOUS_PATTERN = '^[A-Z][A-Z0-9_]{1,19}$';

    public function up(): void
    {
        DB::statement('ALTER TABLE user_favorites DROP CONSTRAINT user_favorites_transaction_code_check');
        $this->rename(self::RENAMES);
        DB::statement("ALTER TABLE user_favorites ADD CONSTRAINT user_favorites_transaction_code_check CHECK (transaction_code ~ '".self::PATTERN."')");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE user_favorites DROP CONSTRAINT user_favorites_transaction_code_check');
        $this->rename(array_flip(self::RENAMES));
        // Una variante con guion que no venga de un código ZW no entra en el formato anterior.
        DB::table('user_favorites')->where('transaction_code', 'like', '%-%')->delete();
        DB::statement("ALTER TABLE user_favorites ADD CONSTRAINT user_favorites_transaction_code_check CHECK (transaction_code ~ '".self::PREVIOUS_PATTERN."')");
    }

    /**
     * @param  array<string, string>  $renames
     */
    private function rename(array $renames): void
    {
        foreach ($renames as $from => $to) {
            DB::table('user_favorites')->where('transaction_code', $from)->update(['transaction_code' => $to]);
        }
    }
};
