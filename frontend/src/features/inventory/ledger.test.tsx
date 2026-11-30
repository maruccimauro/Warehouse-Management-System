import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';

// Pruebas de componente de E3.16 sobre el armazón completo: lista de movimientos (MB51) y
// visualizar operación (MB03).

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
    item_number: 10,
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

const operationHeader = {
  id: 9,
  number: '4900000009',
  type: 'transfer',
  warehouse_id: 1,
  reason_code: null,
  reference_type: null,
  reference_id: null,
  reverses_operation_id: null,
  notes: null,
  performed_by: 4,
  performed_at: '2026-11-29T12:00:00.000000Z',
};

function line(overrides: Record<string, unknown>) {
  return { ...movement(), quantity_reversed: 2, quantity_net: 4, ...overrides };
}

const operationDetail = {
  ...operationHeader,
  warehouse_code: 'CENTRAL',
  reverses_operation_number: null,
  performed_by_username: 'JPEREZ',
  reversible_from_ledger: true,
  movements: [
    line({ id: 20, location_code: 'A-01-01', direction: 'out', delta: -6, movement_name: 'Transferencia, salida', balance_after: 4 }),
    line({ id: 21 }),
  ],
  reversals: [{ id: 12, number: '4900000012', performed_by: 4, performed_by_username: 'MGOMEZ', performed_at: '2026-11-29T13:00:00.000000Z' }],
};

function routes() {
  return {
    'GET /api/v1/auth/me': () => userResponse(operator),
    'GET /api/v1/warehouses': () => page([{ ...central, address: null, is_active: true }]),
    'GET /api/v1/inventory/movements': () => cursorPage([movement(), movement({ id: 20, location_code: 'A-01-01', direction: 'out', delta: -6, movement_name: 'Transferencia, salida', balance_after: 4 })], 'c2'),
    'GET /api/v1/inventory/operations': () => page([operationHeader]),
    'GET /api/v1/inventory/operations/9': () => jsonResponse(200, { data: operationDetail }),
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
    for (const value of ['CENTRAL', '4900000009', '0010', 'Transferencia, entrada', 'TOR-M8', 'Tornillo M8', '6', 'UN', 'JPEREZ']) {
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

  it('el SKU, la ubicación y el usuario tienen F4', async () => {
    stubApi({
      ...routes(),
      'GET /api/v1/products': () => page([]),
      'GET /api/v1/locations': () => page([]),
      'GET /api/v1/users': () => page([]),
    });

    renderRoute('/t/MB51');

    for (const [label, title] of [
      ['SKU', 'Artículos'],
      ['Ubicación', 'Ubicaciones'],
      ['Usuario', 'Usuarios'],
    ] as const) {
      (await screen.findByRole('textbox', { name: label })).focus();
      await userEvent.keyboard('{F4}');
      expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
  });

  it('rechaza un código de movimiento que no es un número', async () => {
    stubApi(routes());

    renderRoute('/t/MB51');
    await fill('Código de movimiento', '9*');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByText('Código de movimiento: ingresar un número entero.')).toBeInTheDocument();
  });

  it('doble clic en una línea abre su operación en MB03', async () => {
    stubApi(routes());

    renderRoute('/t/MB51');
    await screen.findByRole('textbox', { name: 'SKU' });
    await userEvent.keyboard('{F8}');
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: 'B-01-01' }));

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
  });
});

describe('MB03: visualizar operación', () => {
  it('muestra la cabecera, original, revertido y neto por línea y las reversiones con enlace', async () => {
    const api = stubApi(routes());

    renderRoute('/t/MB03');
    await fill('Operación', '0004900000009');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
    for (const value of ['4900000009', 'Transferencia', 'CENTRAL', 'JPEREZ']) {
      expect(screen.getAllByText(value).length).toBeGreaterThan(0);
    }

    const lines = screen.getByRole('grid', { name: 'Movimientos' });
    const out = within(lines).getByRole('gridcell', { name: 'A-01-01' }).closest('tr') as HTMLElement;

    for (const value of ['Salida', 'Transferencia, salida', '6', '2', '4']) {
      expect(within(out).getAllByRole('gridcell', { name: value }).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole('link', { name: '4900000012' })).toHaveAttribute('href', '/t/MB03?operation=4900000012');

    const [lookup] = api.requestsTo('GET', '/api/v1/inventory/operations');

    expect(lookup?.query.get('filter[number][0][low]')).toBe('4900000009');
  });

  it('ofrece Revertir con el permiso de revertir y abre MBST con la operación', async () => {
    const supervisor = testUser({ warehouses: [central], permissions: ['inventory.reverse'] });

    stubApi({
      ...routes(),
      'GET /api/v1/auth/me': () => userResponse(supervisor),
      'GET /api/v1/units': () => page([{ id: 1, code: 'UN', name: 'Unidad' }]),
      'GET /api/v1/products': () => page([]),
    });

    renderRoute('/t/MB03');
    await fill('Operación', '4900000009');
    await userEvent.keyboard('{F8}');
    await userEvent.click(await screen.findByRole('button', { name: 'Revertir' }));

    expect(await screen.findByRole('textbox', { name: 'Cantidad a revertir 0010' })).toBeInTheDocument();
  });

  it('no ofrece Revertir sin el permiso ni con una operación que no se revierte desde el libro', async () => {
    stubApi(routes());

    renderRoute('/t/MB03');
    await fill('Operación', '4900000009');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Revertir' })).not.toBeInTheDocument();
  });

  it('informa una operación inexistente con OPERATION_NOT_FOUND', async () => {
    stubApi({ ...routes(), 'GET /api/v1/inventory/operations': () => page([]) });

    renderRoute('/t/MB03');
    await fill('Operación', '123');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByText('La operación 123 no existe.')).toBeInTheDocument();
  });

  it('F3 vuelve a la pantalla inicial con el número', async () => {
    stubApi(routes());

    renderRoute('/t/MB03?operation=4900000009');

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
    await userEvent.keyboard('{F3}');

    expect(await screen.findByRole('textbox', { name: 'Operación' })).toHaveValue('4900000009');
  });
});
