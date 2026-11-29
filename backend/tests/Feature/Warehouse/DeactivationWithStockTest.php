<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\AdjustStock;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Inventory\Enums\AdjustmentReason;
use App\Modules\Inventory\Enums\MovementDirection;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Support\Facades\DB;

/*
| Bajas lógicas de la estructura que esperaban la tabla stocks (E3.21): un
| depósito con stock físico no se desactiva (REG-015, 409 WAREHOUSE_NOT_EMPTY),
| ni una ubicación con stock físico (REG-027, 409 LOCATION_NOT_EMPTY).
| El stock se carga con las Actions reales de Inventory, con su auditoría.
*/

function emptyCheckLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->norte = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = emptyCheckLocation($this->central, 'A-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->admin = userWithAccess(Role::Administrator);
    $this->actingAs($this->admin);
});

function emptyCheckLoad(Location $location, int $quantity): void
{
    app(LoadInitialStock::class)($location->warehouse_id, [new AdjustmentItem(test()->bolt->id, $location->id, $quantity)], test()->admin->id);
}

describe('warehouse (REG-015)', function () {
    it('rejects deactivating a warehouse with physical stock and changes nothing (409)', function () {
        emptyCheckLoad($this->a, 5);

        $this->patchJson("/api/v1/warehouses/{$this->central->id}", ['is_active' => false, 'name' => 'Central cerrado'])
            ->assertStatus(409)
            ->assertJsonPath('code', 'WAREHOUSE_NOT_EMPTY')
            ->assertJsonPath('detail', 'El depósito CENTRAL tiene stock físico y no se puede desactivar.')
            ->assertJsonPath('context.warehouse_id', $this->central->id);

        $this->central->refresh();

        expect($this->central->is_active)->toBeTrue()
            ->and($this->central->name)->toBe('Depósito central')
            ->and(DB::table('audit_logs')->where('action', 'warehouse.deactivated')->exists())->toBeFalse();
    });

    it('deactivates a warehouse whose stock went back to zero', function () {
        emptyCheckLoad($this->a, 5);
        app(AdjustStock::class)($this->central->id, MovementDirection::Out, AdjustmentReason::Loss, [new AdjustmentItem($this->bolt->id, $this->a->id, 5)], $this->admin->id);

        $this->patchJson("/api/v1/warehouses/{$this->central->id}", ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);
    });

    it('does not count the stock of another warehouse', function () {
        emptyCheckLoad(emptyCheckLocation($this->norte, 'N-01-01'), 5);

        $this->patchJson("/api/v1/warehouses/{$this->central->id}", ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);
    });

    it('still edits the name of a warehouse with stock', function () {
        emptyCheckLoad($this->a, 5);

        $this->patchJson("/api/v1/warehouses/{$this->central->id}", ['is_active' => true, 'name' => 'Central renovado'])
            ->assertOk()
            ->assertJsonPath('data.name', 'Central renovado');
    });
});

describe('location (REG-027)', function () {
    it('rejects deactivating a location with physical stock and changes nothing (409)', function () {
        emptyCheckLoad($this->a, 5);

        $this->patchJson("/api/v1/locations/{$this->a->id}", ['status' => 'inactive', 'max_units' => 50])
            ->assertStatus(409)
            ->assertJsonPath('code', 'LOCATION_NOT_EMPTY')
            ->assertJsonPath('detail', 'La ubicación A-01-01 tiene stock físico y no se puede desactivar.')
            ->assertJsonPath('context.location_id', $this->a->id);

        $this->a->refresh();

        expect($this->a->status)->toBe(LocationStatus::Active)
            ->and($this->a->max_units)->toBeNull();
    });

    it('deactivates a location whose stock went back to zero', function () {
        emptyCheckLoad($this->a, 5);
        app(AdjustStock::class)($this->central->id, MovementDirection::Out, AdjustmentReason::Loss, [new AdjustmentItem($this->bolt->id, $this->a->id, 5)], $this->admin->id);

        $this->patchJson("/api/v1/locations/{$this->a->id}", ['status' => 'inactive'])
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');
    });

    it('does not count the stock of another location of the warehouse', function () {
        emptyCheckLoad(emptyCheckLocation($this->central, 'A-01-02'), 5);

        $this->patchJson("/api/v1/locations/{$this->a->id}", ['status' => 'inactive'])
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');
    });

    it('still edits the coordinates and the capacity of a location with stock', function () {
        emptyCheckLoad($this->a, 5);

        $this->patchJson("/api/v1/locations/{$this->a->id}", ['status' => 'active', 'max_units' => 50])
            ->assertOk()
            ->assertJsonPath('data.max_units', 50);
    });
});
