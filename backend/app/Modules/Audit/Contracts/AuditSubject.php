<?php

namespace App\Modules\Audit\Contracts;

/**
 * Entidad auditada que se identifica ante el usuario con una clave legible:
 * el código de una ubicación, el SKU de un artículo, el número de una
 * operación. La lista de auditoría (SCU3, E3.22) la muestra como objeto del
 * registro, como la clave de la tabla en el registro de cambios de SAP. Una
 * entidad que no implementa el contrato se muestra con su id.
 */
interface AuditSubject
{
    public function auditKey(): string;
}
