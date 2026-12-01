<?php

namespace App\Modules\Warehouse\Models;

use App\Modules\Audit\Contracts\AuditSubject;
use App\Modules\Warehouse\Database\Factories\WarehouseFactory;
use App\Modules\Warehouse\Models\Concerns\ScopedByWarehouse;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Depósito. Se crea con CreateWarehouse, que agrega sus zonas y ubicaciones
 * de sistema; se desactiva, nunca se borra.
 *
 * @property int $id
 * @property string $code
 * @property string $name
 * @property string|null $address
 * @property bool $is_active
 * @property Carbon $created_at
 * @property Carbon $updated_at
 */
#[Fillable(['code', 'name', 'address', 'is_active'])]
#[UseFactory(WarehouseFactory::class)]
class Warehouse extends Model implements AuditSubject
{
    /** @use HasFactory<WarehouseFactory> */
    use HasFactory, ScopedByWarehouse;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }

    /**
     * Los códigos se guardan en mayúsculas (warehouses_code_uppercase_check).
     *
     * @return Attribute<string, string>
     */
    protected function code(): Attribute
    {
        return Attribute::make(set: fn (string $value): string => mb_strtoupper(trim($value)));
    }

    /**
     * El alcance de un depósito es el propio depósito.
     */
    protected function warehouseScopeColumn(): string
    {
        return 'id';
    }

    /**
     * @return HasMany<Zone, $this>
     */
    public function zones(): HasMany
    {
        return $this->hasMany(Zone::class);
    }

    /**
     * @return HasMany<Location, $this>
     */
    public function locations(): HasMany
    {
        return $this->hasMany(Location::class);
    }

    /**
     * Clave del objeto en la lista de auditoría: el código del depósito.
     */
    public function auditKey(): string
    {
        return $this->code;
    }
}
