<?php

namespace App\Modules\Audit\Http\Resources;

use App\Modules\Audit\Contracts\AuditSubject;
use App\Modules\Audit\Models\AuditLog;
use App\Shared\Numbering\InternalNumber;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Registro de auditoría de la lista (SCU3). auditable_key es la clave legible
 * de la entidad (AuditSubject) o su id si no la tiene o ya no existe. La IP y
 * el identificador de petición viajan con el registro: la pantalla los muestra
 * solo en el detalle (A10 de E3.22). Los valores antes y después salen como
 * se grabaron.
 *
 * @property AuditLog $resource
 */
class AuditLogResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $operationNumber = $this->resource->getAttribute('operation_number');

        return [
            'id' => $this->resource->id,
            'occurred_at' => $this->resource->occurred_at->toJSON(),
            'user_id' => $this->resource->user_id,
            'username' => $this->whenHas('username'),
            'warehouse_id' => $this->resource->warehouse_id,
            'warehouse_code' => $this->whenHas('warehouse_code'),
            'action' => $this->resource->action,
            'auditable_type' => $this->resource->auditable_type,
            'auditable_id' => $this->resource->auditable_id,
            'auditable_key' => $this->auditableKey(),
            'before' => $this->resource->before,
            'after' => $this->resource->after,
            'operation_id' => $this->resource->operation_id,
            'operation_number' => is_numeric($operationNumber) ? InternalNumber::format((int) $operationNumber) : null,
            'ip' => $this->resource->ip,
            'request_id' => $this->resource->request_id,
        ];
    }

    private function auditableKey(): string
    {
        $auditable = $this->resource->relationLoaded('auditable') ? $this->resource->auditable : null;

        return $auditable instanceof AuditSubject ? $auditable->auditKey() : (string) $this->resource->auditable_id;
    }
}
