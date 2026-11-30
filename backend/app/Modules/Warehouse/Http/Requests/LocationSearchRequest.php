<?php

namespace App\Modules\Warehouse\Http\Requests;

use App\Modules\Identity\Models\User;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Models\Location;
use App\Shared\Http\Listing\FilterMode;
use App\Shared\Http\Listing\ListRequest;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

/**
 * GET /locations: ubicaciones de todos los depósitos visibles (REG-005), para
 * la ayuda de búsqueda de ubicación filtrada por los depósitos y zonas de la
 * pantalla o de la fila, uno o varios, rangos incluidos (regla de diseño de
 * pantallas del 30/11/2026, como los parámetros que una ayuda de búsqueda de
 * SAP toma de los campos de la dynpro). Cada fila trae el código de su
 * depósito y de su zona, que son columnas fijas del F4.
 *
 * Depósito y zona se filtran por id o por código con criterio de selección; el
 * código de zona abarca la zona de ese código en cada depósito. Un depósito
 * fuera del alcance de consulta no devuelve nada, como uno sin ubicaciones.
 * También es el listado de la lista de ubicaciones (LX03), que acota por zona
 * con criterio de selección y ordena por pasillo, estantería y nivel.
 */
class LocationSearchRequest extends ListRequest
{
    protected function filters(): array
    {
        return [
            'warehouse_id' => FilterMode::In,
            'warehouse_code' => FilterMode::Selection,
            'zone_id' => FilterMode::In,
            'zone_code' => FilterMode::Selection,
            'code' => FilterMode::Selection,
            'status' => FilterMode::In,
            'is_system' => FilterMode::Exact,
        ];
    }

    protected function columns(): array
    {
        return [
            'warehouse_code' => 'warehouses.code',
            'zone_code' => 'zones.code',
        ];
    }

    protected function sorts(): array
    {
        return ['code', 'warehouse_code', 'zone_code', 'aisle', 'rack', 'level', 'status'];
    }

    protected function defaultSort(): string
    {
        return 'code';
    }

    protected function filterValueRules(): array
    {
        return [
            'warehouse_id' => ['integer', 'min:1'],
            'zone_id' => ['integer', 'min:1'],
            'status' => [Rule::enum(LocationStatus::class)],
            'is_system' => ['boolean'],
        ];
    }

    /**
     * @return LengthAwarePaginator<int, Location>
     */
    public function locations(User $user): LengthAwarePaginator
    {
        $query = Location::query()
            ->visibleTo($user)
            ->join('warehouses', 'warehouses.id', '=', 'locations.warehouse_id')
            ->join('zones', 'zones.id', '=', 'locations.zone_id')
            ->select([
                'locations.*',
                'warehouses.code as warehouse_code',
                'zones.code as zone_code',
            ]);

        return $this->paginate($query);
    }
}
