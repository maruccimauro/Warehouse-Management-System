<?php

namespace App\Modules\Inventory\Http\Resources;

use App\Modules\Inventory\Models\InventoryOperation;
use App\Modules\Inventory\Models\StockMovement;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Operación de inventario con sus líneas ordenadas por posición y dirección
 * (salida antes que entrada). La usan las operaciones manuales (E3.04 en
 * adelante) y la consulta de operaciones (E3.12): en la lista va sin líneas, y
 * en el detalle (detailRelations) cada línea suma lo revertido y el neto, y la
 * operación, el número del documento origen, el de la operación que revierte
 * y sus reversiones.
 *
 * @property InventoryOperation $resource
 */
class InventoryOperationResource extends JsonResource
{
    /**
     * Relaciones que el recurso muestra: líneas por posición, la salida antes
     * que la entrada, con el SKU, el nombre del artículo y el código de ubicación. Con prefijo, para
     * cargarlas desde un documento ('operations.').
     *
     * @return array<int|string, string|(Closure(Relation<*, *, *>): mixed)>
     */
    public static function relations(string $prefix = ''): array
    {
        return [
            $prefix.'movements' => fn (Relation $query) => $query->orderBy('item_number')->orderByDesc('direction')->orderBy('id'),
            $prefix.'movements.product:id,sku,name',
            $prefix.'movements.location:id,code',
        ];
    }

    /**
     * Relaciones del detalle (GET /inventory/operations/{id}): las líneas con
     * lo revertido de cada una (la suma de los delta de sus reversiones, como
     * OperationReversal::remaining), el nombre del artículo y el texto del
     * código de movimiento; el depósito y el usuario por su código; el
     * documento origen, la operación revertida y las reversiones en orden.
     *
     * @return array<int|string, string|(Closure(Relation<*, *, *>): mixed)>
     */
    public static function detailRelations(InventoryOperation $operation): array
    {
        $relations = [
            ...self::relations(),
            'movements' => function (Relation $query): void {
                $query->withSum('reversals', 'delta');
                StockMovement::selectMovementName($query->getQuery());
                $query->orderBy('item_number')->orderByDesc('direction')->orderBy('id');
            },
            'warehouse:id,code',
            'performer:id,username',
            'reversedOperation:id,number',
            'reversals' => fn (Relation $query) => $query->select(['id', 'number', 'reverses_operation_id', 'performed_by', 'performed_at'])->orderBy('id'),
            'reversals.performer:id,username',
        ];

        // Un tipo de documento de una etapa posterior todavía no tiene modelo
        // en el morph map: se muestra solo su tipo e id.
        if ($operation->reference_type !== null && Relation::getMorphedModel($operation->reference_type) !== null) {
            $relations[] = 'reference';
        }

        return $relations;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $reference = $this->resource->relationLoaded('reference') ? $this->resource->reference : null;

        return [
            'id' => $this->resource->id,
            'number' => $this->resource->formattedNumber(),
            'type' => $this->resource->type->value,
            'warehouse_id' => $this->resource->warehouse_id,
            'warehouse_code' => $this->whenLoaded('warehouse', fn (): ?string => $this->resource->warehouse?->code),
            'reason_code' => $this->resource->reason_code?->value,
            'reference_type' => $this->resource->reference_type,
            'reference_id' => $this->resource->reference_id,
            'reference_number' => $this->when(
                $this->resource->relationLoaded('reference'),
                fn (): ?string => self::documentNumber($reference),
            ),
            'reverses_operation_id' => $this->resource->reverses_operation_id,
            'reverses_operation_number' => $this->whenLoaded('reversedOperation', fn (): ?string => $this->resource->reversedOperation?->formattedNumber()),
            'notes' => $this->resource->notes,
            'performed_by' => $this->resource->performed_by,
            'performed_by_username' => $this->whenLoaded('performer', fn (): ?string => $this->resource->performer?->username),
            'performed_at' => $this->resource->performed_at->toJSON(),
            'reversible_from_ledger' => $this->when($this->resource->relationLoaded('movements'), fn (): bool => $this->reversibleFromLedger()),
            'movements' => StockMovementResource::collection($this->whenLoaded('movements')),
            'reversals' => $this->whenLoaded('reversals', fn (): array => $this->resource->reversals->map(fn (InventoryOperation $reversal): array => [
                'id' => $reversal->id,
                'number' => $reversal->formattedNumber(),
                'performed_by' => $reversal->performed_by,
                'performed_by_username' => $reversal->relationLoaded('performer') ? $reversal->performer?->username : null,
                'performed_at' => $reversal->performed_at->toJSON(),
            ])->all()),
        ];
    }

    /**
     * Número para mostrar del documento origen, si el documento lo tiene.
     */
    private static function documentNumber(?Model $reference): ?string
    {
        $number = $reference !== null && method_exists($reference, 'formattedNumber') ? $reference->formattedNumber() : null;

        return is_string($number) ? $number : null;
    }

    /**
     * Se revierte desde el libro: lo admite el tipo y ninguna línea consumió
     * una reserva (las mismas condiciones que valida ReverseOperation). Que
     * le quede saldo se ve en el neto de cada línea.
     */
    private function reversibleFromLedger(): bool
    {
        return $this->resource->type->reversibleFromLedger()
            && $this->resource->movements->every(fn (StockMovement $movement): bool => $movement->reservation_id === null);
    }
}
