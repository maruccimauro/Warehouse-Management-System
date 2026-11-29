<?php

use App\Modules\Catalog\Actions\SetProductAdjustmentThresholds;
use App\Modules\Catalog\Enums\ProductStatus;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use PHPUnit\Framework\Assert;
use Tests\Support\InventoryOperationGenerator;
use Tests\Support\ReconciledInventory;

/*
| Prueba de propiedades del inventario (E3.13, INV-002, D12): 500 acciones al
| azar, válidas e inválidas, con las Actions reales. Cada rechazo no deja
| rastro, cada 50 pasos y al final el inventario concilia, y wms:reconcile
| termina sin diferencias.
|
| La semilla sale en el mensaje de cualquier fallo; para repetir la secuencia:
|   docker compose exec -e WMS_PROPERTY_SEED=<semilla> app php artisan test --filter=InventoryPropertyTest
*/

const PROPERTY_STEPS = 500;

const PROPERTY_RECONCILE_EVERY = 50;

it('keeps the inventory reconciled through a random sequence of valid and invalid operations', function () {
    $seedFromEnvironment = getenv('WMS_PROPERTY_SEED');
    $seed = is_string($seedFromEnvironment) && $seedFromEnvironment !== '' ? (int) $seedFromEnvironment : random_int(1, PHP_INT_MAX);

    $warehouse = app(CreateWarehouse::class)('PROP', 'Depósito de la prueba de propiedades');
    $zone = $warehouse->zones()->create(['code' => 'ALM', 'name' => 'Almacenamiento', 'type' => ZoneType::Storage]);
    $locations = collect(['A-01-01' => null, 'A-01-02' => null, 'B-01-01' => null, 'B-01-02' => 80])
        ->map(fn (?int $maxUnits, string $code): Location => $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code, 'max_units' => $maxUnits]))
        ->values()
        ->all();
    $systemLocations = $warehouse->locations()->where('is_system', true)->orderBy('code')->get()->all();

    $products = [
        Product::factory()->create(['sku' => 'TOR-M8']),
        Product::factory()->create(['sku' => 'TUE-M8']),
        Product::factory()->create(['sku' => 'ARA-M8']),
        Product::factory()->create(['sku' => 'BLQ-01', 'status' => ProductStatus::Blocked]),
    ];
    // Los ajustes de más de 25 unidades de TOR-M8 quedan pendientes de aprobación.
    app(SetProductAdjustmentThresholds::class)($products[0], $warehouse, 25, 25);

    $generator = new InventoryOperationGenerator(
        $seed, $warehouse, $locations, $systemLocations, $products, User::factory()->create(), User::factory()->create(),
    );

    $recent = [];

    for ($step = 1; $step <= PROPERTY_STEPS; $step++) {
        try {
            $recent[] = "{$step}. ".$generator->step($step);
            $recent = array_slice($recent, -8);

            if ($step % PROPERTY_RECONCILE_EVERY === 0) {
                ReconciledInventory::assertReconciled("paso {$step}");
            }
        } catch (Throwable $exception) {
            Assert::fail(sprintf(
                "Semilla %d (repetir con WMS_PROPERTY_SEED=%d), paso %d.\nÚltimos pasos:\n%s\n%s: %s\nen %s:%d",
                $seed, $seed, $step, implode("\n", $recent), $exception::class, $exception->getMessage(), $exception->getFile(), $exception->getLine(),
            ));
        }
    }

    $this->artisan('wms:reconcile')->assertSuccessful();

    // La secuencia ejercita tanto confirmaciones como rechazos de reglas distintas.
    $rejections = array_diff_key($generator->tally, ['accepted' => 0]);
    $summary = "Semilla {$seed}: ".json_encode($generator->tally);

    expect($generator->tally['accepted'] ?? 0)->toBeGreaterThanOrEqual(150, $summary)
        ->and(array_sum($rejections))->toBeGreaterThanOrEqual(50, $summary)
        ->and(count($rejections))->toBeGreaterThanOrEqual(6, $summary);
});
