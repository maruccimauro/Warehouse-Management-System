import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { auditValueRows } from './auditApi';

// Pruebas de componente de E3.22 sobre el armazón completo: lista de auditoría (SCU3).

const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };
const auditor = testUser({ permissions: ['audit.view'], warehouses: [central] });

function auditLog(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    occurred_at: '2026-11-29T12:00:00.000000Z',
    user_id: 4,
    username: 'JPEREZ',
    warehouse_id: 1,
    warehouse_code: 'CENTRAL',
    action: 'location.blocked',
    auditable_type: 'location',
    auditable_id: 6,
    auditable_key: 'A-01-01',
    before: { status: 'active', status_reason: null },
    after: { status: 'blocked', status_reason: 'Rack dañado' },
    operation_id: null,
    operation_number: null,
    ip: '10.0.0.15',
    request_id: '0193a4b2-7c1d-7e2f-9a3b-4c5d6e7f8a9b',
    ...overrides,
  };
}

function cursorPage(items: unknown[], next: string | null = null) {
  return jsonResponse(200, { data: items, meta: { path: '', per_page: 50, next_cursor: next, prev_cursor: null } });
}

function routes() {
  return {
    'GET /api/v1/auth/me': () => userResponse(auditor),
    'GET /api/v1/warehouses': () =>
      jsonResponse(200, { data: [{ ...central, address: null, is_active: true }], meta: { current_page: 1, last_page: 1, per_page: 200, total: 1 } }),
    'GET /api/v1/audit-logs': () =>
      cursorPage([
        auditLog(),
        auditLog({
          id: 6,
          action: 'inventory_operation.created',
          auditable_type: 'inventory_operation',
          auditable_key: '0000000009',
          before: null,
          after: { number: 9, lines: 2 },
          operation_id: 9,
          operation_number: '0000000009',
        }),
        auditLog({ id: 5, action: 'product.recalled', auditable_type: 'batch', auditable_key: '15', warehouse_id: null, warehouse_code: null }),
      ]),
  };
}

async function fill(label: string, text: string) {
  const field = await screen.findByRole('textbox', { name: label });

  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.tab();
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SCU3: lista de auditoría', () => {
  it('no se abre sin audit.view', async () => {
    stubApi({ ...routes(), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central] })) });

    renderRoute('/t/SCU3');

    expect(await screen.findByText(/no tiene autorización/i)).toBeInTheDocument();
  });

  it('parte del LGN, envía los criterios con la fecha y la zona horaria, y lista por cursor', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/SCU3');

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    await fill('Usuario', 'jperez');
    await fill('Acción', 'user.*');
    await fill('Entidad', 'Ubicación');
    fireEvent.change(screen.getByLabelText('Fecha', { selector: 'input:not([aria-labelledby])' }), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('Fecha hasta'), { target: { value: '2026-11-29' } });
    await userEvent.keyboard('{F8}');

    const row = (await screen.findByRole('gridcell', { name: 'A-01-01' })).closest('tr');

    expect(row).not.toBeNull();
    for (const value of ['CENTRAL', 'JPEREZ', 'Ubicación bloqueada', 'Ubicación']) {
      expect(within(row as HTMLElement).getAllByRole('gridcell', { name: value }).length).toBeGreaterThan(0);
    }
    // La IP y el identificador de petición no van en la grilla.
    expect(screen.queryByText('10.0.0.15')).not.toBeInTheDocument();
    // La operación enlaza a su visualización; una acción y una entidad desconocidas se muestran con su código.
    expect(screen.getByRole('link', { name: '0000000009' })).toHaveAttribute('href', '/t/MB03?operation=0000000009');
    expect(screen.getByRole('gridcell', { name: 'product.recalled' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: 'batch' })).toBeInTheDocument();

    const [first] = api.requestsTo('GET', '/api/v1/audit-logs');

    expect(first?.query.get('filter[warehouse_code][0][low]')).toBe('CENTRAL');
    expect(first?.query.get('filter[username][0][low]')).toBe('JPEREZ');
    expect(first?.query.get('filter[action][0][option]')).toBe('CP');
    expect(first?.query.get('filter[action][0][low]')).toBe('user.*');
    expect(first?.query.get('filter[auditable_type][0][low]')).toBe('location');
    expect(first?.query.get('filter[occurred_at][0][option]')).toBe('BT');
    expect(first?.query.get('filter[occurred_at][0][low]')).toBe('2026-11-20');
    expect(first?.query.get('filter[occurred_at][0][high]')).toBe('2026-11-29');
    expect(first?.query.get('timezone')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(first?.query.get('sort')).toBe('-occurred_at');
  });

  it('la acción y la entidad tienen F4 con su texto', async () => {
    stubApi(routes());

    renderRoute('/t/SCU3');

    for (const [label, title, text] of [
      ['Acción', 'Acciones', 'Roles modificados'],
      ['Entidad', 'Entidades', 'Operación de stock'],
    ] as const) {
      (await screen.findByRole('textbox', { name: label })).focus();
      await userEvent.keyboard('{F4}');
      const dialog = await screen.findByRole('dialog', { name: title });
      expect(within(dialog).getByRole('gridcell', { name: text })).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
  });

  it('doble clic abre el detalle con antes y después, la IP y la petición; F3 vuelve a la lista', async () => {
    stubApi(routes());

    renderRoute('/t/SCU3');
    await screen.findByRole('textbox', { name: 'Acción' });
    await userEvent.keyboard('{F8}');
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: 'A-01-01' }));

    expect(await screen.findByRole('heading', { name: 'Registro' })).toBeInTheDocument();
    expect(screen.getByText('10.0.0.15')).toBeInTheDocument();
    expect(screen.getByText('0193a4b2-7c1d-7e2f-9a3b-4c5d6e7f8a9b')).toBeInTheDocument();

    const status = screen.getByRole('gridcell', { name: 'Estado' }).closest('tr') as HTMLElement;
    for (const value of ['active', 'blocked', 'Sí']) {
      expect(within(status).getByRole('gridcell', { name: value })).toBeInTheDocument();
    }
    expect(screen.getByRole('gridcell', { name: 'Rack dañado' })).toBeInTheDocument();

    await userEvent.keyboard('{F3}');

    expect(await screen.findByRole('grid', { name: 'Registros de auditoría' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Registro' })).not.toBeInTheDocument();
  });
});

describe('auditValueRows', () => {
  it('une los atributos de antes y después y marca los que cambian', () => {
    expect(auditValueRows({ before: { status: 'active', items: [10] }, after: { status: 'blocked', items: [10], notes: 'x' } })).toEqual([
      { attribute: 'status', before: 'active', after: 'blocked', changed: true },
      { attribute: 'items', before: [10], after: [10], changed: false },
      { attribute: 'notes', before: undefined, after: 'x', changed: true },
    ]);
  });
});
