import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';

// Pruebas de componente de E3.16 sobre el armazón completo: lista de movimientos (MB51).

const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };
const operator = testUser({ warehouses: [central] });

function movement(overrides: Record<string, unknown> = {}) {
  return {
    id: 21,
    operation_id: 9,
    operation_number: '4900000009',
    operation_type: 'transfer',
    performed_by: 4,
    performed_by_username: 'JPEREZ',
    warehouse_id: 1,
    warehouse_code: 'CENTRAL',
    item_number: 1,
    product_id: 3,
    sku: 'TOR-M8',
    product_name: 'Tornillo M8',
    base_uom_code: 'UN',
    location_id: 6,
    location_code: 'B-01-01',
    movement_code: 931,
    movement_name: 'Transferencia, entrada',
    direction: 'in',
    delta: 6,
    balance_after: 6,
    reservation_id: null,
    reverses_movement_id: null,
    created_at: '2026-11-29T12:00:00.000000Z',
    ...overrides,
  };
}

function cursorPage(items: unknown[], next: string | null = null) {
  return jsonResponse(200, { data: items, meta: { path: '', per_page: 50, next_cursor: next, prev_cursor: null } });
}

function page(items: unknown[]) {
  return jsonResponse(200, { data: items, meta: { current_page: 1, last_page: 1, per_page: 200, total: items.length } });
}

function routes() {
  return {
    'GET /api/v1/auth/me': () => userResponse(operator),
    'GET /api/v1/warehouses': () => page([{ ...central, address: null, is_active: true }]),
    'GET /api/v1/inventory/movements': () => cursorPage([movement(), movement({ id: 20, location_code: 'A-01-01', direction: 'out', delta: -6, movement_name: 'Transferencia, salida', balance_after: 4 })], 'c2'),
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

describe('MB51: lista de movimientos', () => {
  it('parte del LGN, envía los criterios con la fecha y la zona horaria, y lista por cursor sin total', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB51');

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    await fill('SKU', 'tor*');
    await fill('Código de movimiento', '931');
    await fill('Usuario', 'jperez');
    fireEvent.change(screen.getByLabelText('Fecha', { selector: 'input:not([aria-labelledby])' }), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('Fecha hasta'), { target: { value: '2026-11-29' } });
    await userEvent.keyboard('{F8}');

    const row = (await screen.findByRole('gridcell', { name: 'B-01-01' })).closest('tr');

    expect(row).not.toBeNull();
    for (const value of ['CENTRAL', '4900000009', 'Transferencia, entrada', 'TOR-M8', 'Tornillo M8', '6', 'UN', 'JPEREZ']) {
      expect(within(row as HTMLElement).getAllByRole('gridcell', { name: value }).length).toBeGreaterThan(0);
    }
    // El código enlaza a su explicación en la referencia de movimientos.
    expect(within(row as HTMLElement).getByRole('link', { name: '931' })).toHaveAttribute('href', '/docs/referencia/movimientos#mov-931');
    expect(screen.getByText('1–2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toHaveAttribute('aria-disabled', 'false');

    const [first] = api.requestsTo('GET', '/api/v1/inventory/movements');

    expect(first?.query.get('filter[warehouse_code][0][low]')).toBe('CENTRAL');
    expect(first?.query.get('filter[sku][0][option]')).toBe('CP');
    expect(first?.query.get('filter[sku][0][low]')).toBe('TOR*');
    expect(first?.query.get('filter[movement_code][0][low]')).toBe('931');
    expect(first?.query.get('filter[username][0][low]')).toBe('JPEREZ');
    expect(first?.query.get('filter[created_at][0][option]')).toBe('BT');
    expect(first?.query.get('filter[created_at][0][low]')).toBe('2026-11-20');
    expect(first?.query.get('filter[created_at][0][high]')).toBe('2026-11-29');
    expect(first?.query.get('timezone')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(first?.query.get('sort')).toBe('-created_at');
    expect(first?.query.has('page')).toBe(false);
  });

  it('rechaza un código de movimiento que no es un número', async () => {
    stubApi(routes());

    renderRoute('/t/MB51');
    await fill('Código de movimiento', '9*');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByText('Código de movimiento: ingresar un número entero.')).toBeInTheDocument();
  });
});
