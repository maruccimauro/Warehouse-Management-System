<?php

use App\Modules\Audit\Models\AuditLog;
use App\Modules\Catalog\Models\Product;
use App\Modules\Identity\Actions\SyncRolesAndPermissions;
use App\Modules\Identity\Authorization\Permission;
use App\Modules\Identity\Authorization\Role;
use App\Modules\Inventory\Actions\LoadInitialStock;
use App\Modules\Inventory\Data\AdjustmentItem;
use App\Modules\Warehouse\Actions\CreateWarehouse;
use App\Modules\Warehouse\Enums\ZoneType;
use App\Modules\Warehouse\Models\Location;
use App\Modules\Warehouse\Models\Warehouse;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/*
| Lista de auditoría (E3.22, D2 y D3 de E3.11): GET /audit-logs con
| audit.view, por cursor sobre (occurred_at, id) y sin total. Los registros
| de un depósito siguen el alcance de consulta (REG-005); los que no tienen
| depósito exigen warehouses.view_all, y los de un usuario, users.view.
*/

function auditListLocation(Warehouse $warehouse, string $code): Location
{
    $zone = $warehouse->zones()->firstOrCreate(['code' => 'ALM'], ['name' => 'Almacenamiento', 'type' => ZoneType::Storage]);

    return $warehouse->locations()->create(['zone_id' => $zone->id, 'code' => $code]);
}

function auditEntry(string $action, Model $auditable, ?Warehouse $warehouse, ?array $before = null, ?array $after = null): AuditLog
{
    $key = $auditable->getKey();

    return AuditLog::query()->create([
        'action' => $action,
        'auditable_type' => $auditable->getMorphClass(),
        'auditable_id' => is_int($key) ? $key : 0,
        'warehouse_id' => $warehouse?->id,
        'before' => $before,
        'after' => $after,
    ]);
}

/**
 * Registros de la respuesta como "acción objeto".
 *
 * @return list<string>
 */
function auditLines(TestResponse $response): array
{
    return array_map(fn (array $log): string => "{$log['action']} {$log['auditable_key']}", $response->json('data'));
}

function listedAuditLogs(string $query = ''): array
{
    return auditLines(test()->getJson('/api/v1/audit-logs'.($query !== '' ? '?'.$query : ''))->assertOk());
}

beforeEach(function () {
    app(SyncRolesAndPermissions::class)();

    $this->central = app(CreateWarehouse::class)('CENTRAL', 'Depósito central');
    $this->north = app(CreateWarehouse::class)('NORTE', 'Depósito norte');
    $this->a = auditListLocation($this->central, 'A-01-01');
    $this->n = auditListLocation($this->north, 'N-01-01');
    $this->bolt = Product::factory()->create(['sku' => 'TOR-M8']);
    $this->admin = userWithAccess(Role::Administrator);
    $this->clerk = userWithAccess(null);

    // Las pruebas corren en una transacción: todos los registros comparten
    // occurred_at y el orden lo desempata el id.
    $this->actingAs($this->admin);
    $this->load = app(LoadInitialStock::class)($this->central->id, [new AdjustmentItem($this->bolt->id, $this->a->id, 10)], $this->admin->id);
    auditEntry('location.blocked', $this->n, $this->north, ['status' => 'active'], ['status' => 'blocked']);
    auditEntry('product.status_changed', $this->bolt, null, ['status' => 'active'], ['status' => 'inactive']);
    auditEntry('user.roles_changed', $this->clerk, null, ['roles' => []], ['roles' => ['operator']]);
});

it('requires audit.view', function () {
    $this->actingAs(userWithAccess(Role::Operator, [$this->central]))
        ->getJson('/api/v1/audit-logs')
        ->assertForbidden()
        ->assertJsonPath('code', 'FORBIDDEN');
});

it('lists every record for the auditor, newest first, with readable keys and without total', function () {
    $this->actingAs(userWithAccess(Role::Auditor));

    $response = $this->getJson('/api/v1/audit-logs')->assertOk();

    expect(auditLines($response))->toBe([
        "user.roles_changed {$this->clerk->username}",
        'product.status_changed TOR-M8',
        'location.blocked N-01-01',
        "inventory_operation.created {$this->load->formattedNumber()}",
    ]);

    $response->assertJsonMissingPath('meta.total')
        ->assertJsonPath('meta.next_cursor', null)
        ->assertJsonPath('data.3.warehouse_code', 'CENTRAL')
        ->assertJsonPath('data.3.username', $this->admin->username)
        ->assertJsonPath('data.3.operation_id', $this->load->id)
        ->assertJsonPath('data.3.operation_number', $this->load->formattedNumber())
        ->assertJsonPath('data.3.auditable_type', 'inventory_operation')
        ->assertJsonPath('data.3.after.lines', 1)
        ->assertJsonPath('data.2.before.status', 'active')
        ->assertJsonPath('data.2.after.status', 'blocked')
        ->assertJsonPath('data.2.username', null)
        ->assertJsonPath('data.1.warehouse_code', null)
        ->assertJsonPath('data.1.operation_number', null);
});

it('returns the ip and the request id of the request that made the change', function () {
    $requestId = '0193a4b2-7c1d-7e2f-9a3b-4c5d6e7f8a9b';
    $this->withHeader('X-Request-Id', $requestId)->postJson("/api/v1/locations/{$this->a->id}/block", ['reason' => 'Rack dañado'])->assertOk();

    $this->withHeaders([])->getJson('/api/v1/audit-logs?per_page=1')
        ->assertOk()
        ->assertJsonPath('data.0.action', 'location.blocked')
        ->assertJsonPath('data.0.auditable_key', 'A-01-01')
        ->assertJsonPath('data.0.ip', '127.0.0.1')
        ->assertJsonPath('data.0.request_id', $requestId);
});

it('limits a user without view_all to the records of the assigned warehouses', function () {
    $this->actingAs(userWithAccess(null, [$this->central])->givePermissionTo(Permission::AuditView->value));

    expect(listedAuditLogs())->toBe(["inventory_operation.created {$this->load->formattedNumber()}"])
        ->and(listedAuditLogs("filter[warehouse_id][]={$this->north->id}"))->toBe([]);
});

it('hides the records of users from whoever cannot view users', function () {
    $this->actingAs(userWithAccess(Role::Supervisor, [$this->central]));

    expect(listedAuditLogs())->toBe([
        'product.status_changed TOR-M8',
        'location.blocked N-01-01',
        "inventory_operation.created {$this->load->formattedNumber()}",
    ]);
});

it('filters by warehouse, user, action, entity and operation', function () {
    $selection = fn (string $field, array ...$entries): string => http_build_query(['filter' => [$field => $entries]]);

    expect(listedAuditLogs($selection('warehouse_code', ['option' => 'EQ', 'low' => 'NORTE'])))->toBe(['location.blocked N-01-01'])
        ->and(listedAuditLogs($selection('warehouse_code', ['sign' => 'E', 'option' => 'EQ', 'low' => 'NORTE'])))->toHaveCount(3)
        ->and(listedAuditLogs($selection('username', ['option' => 'EQ', 'low' => $this->admin->username])))->toBe(["inventory_operation.created {$this->load->formattedNumber()}"])
        ->and(listedAuditLogs("filter[user_id][]={$this->admin->id}"))->toHaveCount(1)
        ->and(listedAuditLogs($selection('action', ['option' => 'CP', 'low' => 'user.*'])))->toBe(["user.roles_changed {$this->clerk->username}"])
        ->and(listedAuditLogs($selection('auditable_type', ['option' => 'EQ', 'low' => 'product'], ['option' => 'EQ', 'low' => 'location'])))->toBe(['product.status_changed TOR-M8', 'location.blocked N-01-01'])
        ->and(listedAuditLogs("filter[operation_id]={$this->load->id}"))->toBe(["inventory_operation.created {$this->load->formattedNumber()}"]);
});

it('filters by the day of the record in the time zone of the request', function () {
    DB::statement('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_prevent_mutation');
    DB::table('audit_logs')->where('action', 'location.blocked')->update(['occurred_at' => '2026-11-11 02:00:00+00']);
    DB::table('audit_logs')->where('action', '<>', 'location.blocked')->update(['occurred_at' => '2026-11-12 12:00:00+00']);
    DB::statement('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_prevent_mutation');

    $day = http_build_query(['filter' => ['occurred_at' => [['option' => 'EQ', 'low' => '2026-11-10']]]]);

    // 02:00 UTC del 11 es todavía el 10 en Buenos Aires (UTC-3).
    expect(listedAuditLogs($day))->toBe([])
        ->and(listedAuditLogs($day.'&timezone=America/Argentina/Buenos_Aires'))->toBe(['location.blocked N-01-01']);
});

it('walks the records forward and back by cursor without repeating or skipping in the same instant', function () {
    $first = $this->getJson('/api/v1/audit-logs?per_page=3')->assertOk();
    $second = $this->getJson((string) $first->json('links.next'))->assertOk();
    $back = $this->getJson((string) $second->json('links.prev'))->assertOk();

    expect(auditLines($first))->toHaveCount(3)
        ->and(auditLines($second))->toBe(["inventory_operation.created {$this->load->formattedNumber()}"])
        ->and(auditLines($back))->toBe(auditLines($first));
});

it('rejects a tampered cursor', function () {
    $this->getJson('/api/v1/audit-logs?cursor=no-es-un-cursor')
        ->assertStatus(422)
        ->assertJsonValidationErrors(['cursor'], 'errors');
});
