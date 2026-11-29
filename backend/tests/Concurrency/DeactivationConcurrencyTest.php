<?php

use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Models\User;
use App\Modules\Inventory\Models\Stock;
use App\Modules\Warehouse\Enums\LocationStatus;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Warehouse;
use Tests\Support\Concurrency\ConcurrentRun;

/*
| Bajas lógicas contra movimientos simultáneos (E3.21). La desactivación toma
| la fila con el bloqueo excluyente y recién entonces consulta el stock; los
| movimientos toman la misma fila con FOR SHARE antes de tocar existencias
| (ADR-003). Sea cual sea el orden en que llegan, nunca queda stock en lo que
| se desactivó: o la desactivación gana y todas las entradas se rechazan, o
| alguna entrada gana y la desactivación se rechaza.
*/

/**
 * Resultado de la desactivación y códigos de las entradas, por separado.
 *
 * @param  list<array<string, mixed>>  $results
 * @return array{0: string, 1: list<string>}
 */
function deactivationOutcomes(array $results): array
{
    $codes = array_map(function (array $result): string {
        if ($result['status'] === 'error') {
            throw new RuntimeException('Un proceso falló: '.json_encode($result));
        }

        return $result['status'] === 'rejected' ? (string) $result['code'] : 'ok';
    }, $results);

    $deactivation = array_shift($codes);

    return [$deactivation, array_values(array_unique($codes))];
}

beforeEach(function () {
    $this->user = User::factory()->create();
    $this->warehouse = Warehouse::factory()->create();
    $zone = $this->warehouse->zones()->create(['code' => 'ALM', 'name' => 'Almacenamiento', 'type' => ZoneType::Storage]);
    $this->a = $this->warehouse->locations()->create(['zone_id' => $zone->id, 'code' => 'A-01-01']);
    $this->product = Product::factory()->create();
    $this->base = ['user' => $this->user->id, 'warehouse' => $this->warehouse->id, 'product' => $this->product->id, 'location' => $this->a->id, 'quantity' => 1];
});

it('never leaves stock in a warehouse deactivated while entries arrive (REG-015)', function () {
    $payloads = [[...$this->base, 'deactivate' => 1], ...array_fill(0, 9, [...$this->base, 'deactivate' => 0])];

    [$deactivation, $entries] = deactivationOutcomes(ConcurrentRun::scenario('enter-or-deactivate-warehouse', $payloads));
    $onHand = (int) Stock::query()->where('warehouse_id', $this->warehouse->id)->sum('quantity_on_hand');

    if ($deactivation === 'ok') {
        expect($entries)->toBe(['WAREHOUSE_INACTIVE'])
            ->and($onHand)->toBe(0)
            ->and($this->warehouse->refresh()->is_active)->toBeFalse();
    } else {
        expect($deactivation)->toBe('WAREHOUSE_NOT_EMPTY')
            ->and($entries)->toBe(['ok'])
            ->and($onHand)->toBe(9)
            ->and($this->warehouse->refresh()->is_active)->toBeTrue();
    }
});

it('never leaves stock in a location deactivated while entries arrive (REG-027)', function () {
    $payloads = [[...$this->base, 'deactivate' => 1], ...array_fill(0, 9, [...$this->base, 'deactivate' => 0])];

    [$deactivation, $entries] = deactivationOutcomes(ConcurrentRun::scenario('enter-or-deactivate-location', $payloads));
    $onHand = (int) Stock::query()->where('location_id', $this->a->id)->sum('quantity_on_hand');

    if ($deactivation === 'ok') {
        expect($entries)->toBe(['LOCATION_BLOCKED'])
            ->and($onHand)->toBe(0)
            ->and($this->a->refresh()->status)->toBe(LocationStatus::Inactive);
    } else {
        expect($deactivation)->toBe('LOCATION_NOT_EMPTY')
            ->and($entries)->toBe(['ok'])
            ->and($onHand)->toBe(9)
            ->and($this->a->refresh()->status)->toBe(LocationStatus::Active);
    }
});
