import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';

// Pruebas de componente de E3.24 sobre el armazón completo: visualizar documento de ajuste
// (MB123) y su enlace desde visualizar operación (MB03).

const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };
const operator = testUser({ warehouses: [central] });

function page(items: unknown[]) {
  return jsonResponse(200, { data: items, meta: { current_page: 1, last_page: 1, per_page: 200, total: items.length } });
}

function item(overrides: Record<string, unknown> = {}) {
  return {
    item_number: 10,
    product_id: 3,
    sku: 'TOR-M8',
    product_name: 'Tornillo M8',
    base_uom_code: 'UN',
    location_id: 6,
    location_code: 'A-01-01',
    quantity: 5,
    approval_threshold: 10,
    status: 'posted',
    operation_id: 9,
    operation_number: '4900000009',
    decided_by: null,
    decided_by_username: null,
    decided_at: null,
    decision_notes: null,
    ...overrides,
  };
}

const adjustment = {
  id: 7,
  number: '5100000007',
  warehouse_id: 1,
  warehouse_code: 'CENTRAL',
  direction: 'out',
  reason_code: 'damage',
  status: 'pending_approval',
  notes: 'Rotura en la estiba',
  created_by: 4,
  created_by_username: 'JPEREZ',
  created_at: '2026-12-03T12:00:00.000000Z',
  items: [
    item(),
    item({ item_number: 20, sku: 'TUE-M8', product_name: 'Tuerca M8', quantity: 30, status: 'pending', operation_id: null, operation_number: null }),
    item({
      item_number: 30,
      quantity: 40,
      status: 'rejected',
      operation_id: null,
      operation_number: null,
      decided_by: 5,
      decided_by_username: 'MGOMEZ',
      decided_at: '2026-12-03T13:00:00.000000Z',
      decision_notes: 'Conteo mal hecho',
    }),
  ],
};

function routes() {
  return {
    'GET /api/v1/auth/me': () => userResponse(operator),
    'GET /api/v1/inventory/adjustments': () => page([{ id: 7 }]),
    'GET /api/v1/inventory/adjustments/7': () => jsonResponse(200, { data: adjustment }),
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

describe('MB123: visualizar documento de ajuste', () => {
  it('muestra la cabecera y todas las posiciones con su estado, la operación y la decisión', async () => {
    const api = stubApi(routes());

    renderRoute('/t/MB123');
    await fill('Documento de ajuste', '0005100000007');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
    for (const value of ['5100000007', 'CENTRAL', 'Salida', 'Daño', 'JPEREZ', 'Rotura en la estiba']) {
      expect(screen.getAllByText(value).length).toBeGreaterThan(0);
    }

    const items = screen.getByRole('grid', { name: 'Posiciones' });
    const rejected = within(items).getByRole('gridcell', { name: 'Conteo mal hecho' }).closest('tr') as HTMLElement;

    for (const value of ['0030', 'Rechazada', 'MGOMEZ', '40']) {
      expect(within(rejected).getAllByRole('gridcell', { name: value }).length).toBeGreaterThan(0);
    }
    expect(within(items).getByRole('gridcell', { name: 'Pendiente' })).toBeInTheDocument();
    expect(within(items).getByRole('link', { name: '4900000009' })).toHaveAttribute('href', '/t/MB03?operation=4900000009');

    const [lookup] = api.requestsTo('GET', '/api/v1/inventory/adjustments');

    expect(lookup?.query.get('filter[number][0][low]')).toBe('5100000007');
    expect(lookup?.query.get('filter[status]')).toBe('');
  });

  it('informa un documento inexistente con ADJUSTMENT_NOT_FOUND', async () => {
    stubApi({ ...routes(), 'GET /api/v1/inventory/adjustments': () => page([]) });

    renderRoute('/t/MB123');
    await fill('Documento de ajuste', '123');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByText('El documento de ajuste 123 no existe.')).toBeInTheDocument();
  });

  it('se abre con el documento cargado y F3 vuelve a la pantalla inicial con el número', async () => {
    stubApi(routes());

    renderRoute('/t/MB123?adjustment=5100000007');

    expect(await screen.findByRole('heading', { name: 'Cabecera' })).toBeInTheDocument();
    await userEvent.keyboard('{F3}');

    expect(await screen.findByRole('textbox', { name: 'Documento de ajuste' })).toHaveValue('5100000007');
  });

  it('MB03 enlaza el documento de ajuste de origen a MB123', async () => {
    const operation = {
      id: 9,
      number: '4900000009',
      type: 'adjustment_out',
      warehouse_id: 1,
      warehouse_code: 'CENTRAL',
      reason_code: 'damage',
      reference_type: 'stock_adjustment',
      reference_id: 7,
      reference_number: '5100000007',
      reverses_operation_id: null,
      reverses_operation_number: null,
      notes: null,
      performed_by: 4,
      performed_by_username: 'JPEREZ',
      performed_at: '2026-12-03T12:00:00.000000Z',
      reversible_from_ledger: false,
      movements: [],
      reversals: [],
    };

    stubApi({
      ...routes(),
      'GET /api/v1/inventory/operations': () => page([operation]),
      'GET /api/v1/inventory/operations/9': () => jsonResponse(200, { data: operation }),
    });

    renderRoute('/t/MB03?operation=4900000009');

    expect(await screen.findByRole('link', { name: 'Ajuste 5100000007' })).toHaveAttribute('href', '/t/MB123?adjustment=5100000007');
  });
});
