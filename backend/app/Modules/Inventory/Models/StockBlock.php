<?php

namespace App\Modules\Inventory\Models;

use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Enums\StockBlockReason;
use App\Modules\Inventory\Enums\StockBlockStatus;
use App\Modules\Inventory\Models\Concerns\WrittenOnlyByStockLedger;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Bloqueo de una cantidad de una existencia (E3.08), como el stock bloqueado
 * de SAP: mientras está activo compromete quantity_blocked por lo que le queda
 * sin liberar, que no se puede retirar ni reservar. Se libera en una o varias
 * veces; pasa a released cuando no le queda nada. Lo crean y lo liberan solo
 * los métodos de StockLedger, que mueven quantity_blocked en la misma
 * escritura.
 *
 * @property int $id
 * @property int $stock_id
 * @property int $quantity
 * @property int $quantity_released
 * @property-read int $quantity_remaining
 * @property StockBlockReason $reason_code
 * @property string|null $notes
 * @property StockBlockStatus $status
 * @property int $created_by
 * @property int|null $released_by
 * @property Carbon|null $released_at
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
#[Fillable(['stock_id', 'quantity', 'quantity_released', 'reason_code', 'notes', 'status', 'created_by', 'released_by', 'released_at'])]
class StockBlock extends Model
{
    use WrittenOnlyByStockLedger;

    /**
     * Valores por defecto de la base, para que un registro recién creado los
     * tenga en memoria.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'quantity_released' => 0,
        'status' => 'active',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'quantity_released' => 'integer',
            'reason_code' => StockBlockReason::class,
            'status' => StockBlockStatus::class,
            'released_at' => 'datetime',
        ];
    }

    /**
     * Lo que sigue bloqueado: la cantidad menos lo ya liberado.
     *
     * @return Attribute<int, never>
     */
    protected function quantityRemaining(): Attribute
    {
        return Attribute::get(fn (): int => $this->quantity - $this->quantity_released);
    }

    /**
     * @return BelongsTo<Stock, $this>
     */
    public function stock(): BelongsTo
    {
        return $this->belongsTo(Stock::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function releaser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'released_by');
    }
}
