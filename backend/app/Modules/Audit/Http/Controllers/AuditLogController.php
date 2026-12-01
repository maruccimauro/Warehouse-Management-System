<?php

namespace App\Modules\Audit\Http\Controllers;

use App\Modules\Audit\Http\Requests\AuditLogListRequest;
use App\Modules\Audit\Http\Resources\AuditLogResource;
use App\Modules\Identity\Models\User;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Lista de auditoría (E3.22): GET /audit-logs, paginada por cursor, con
 * audit.view y el alcance de AuditLog::visibleTo.
 */
final class AuditLogController
{
    public function index(AuditLogListRequest $request): AnonymousResourceCollection
    {
        /** @var User $user la ruta exige auth:sanctum */
        $user = $request->user();

        return AuditLogResource::collection($request->logs($user));
    }
}
