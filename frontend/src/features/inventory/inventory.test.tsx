import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';

// Pruebas de componente de E3.15 sobre el armazón completo: lista de stock.

const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };
const north = { id: 2, code: 'NORTE', name: 'Depósito norte' };

const operator = testUser({ warehouses: [central] });

const categories = [
  { id: 1, parent_id: null, name: 'Ferretería' },
  { id: 2, parent_id: 1, name: 'Tornillos' },
];

function stock(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    warehouse_id: 1,
    warehouse_code: 'CENTRAL',
    product_id: 3,
    sku: 'TOR-M8',
    product_name: 'Tornillo M8',
    base_uom_code: 'UN',
    location_id: 5,
    location_code: 'A-01-01',
    zone_id: 10,
    zone_code: 'ALM',
    quantity_on_hand: 1250,
    quantity_reserved: 200,
    quantity_blocked: 50,
    quantity_available: 1000,
    last_movement_at: '2026-11-29T12:00:00.000000Z',
    ...overrides,
  };
}

const product = {
  id: 3,
  sku: 'TOR-M8',
  barcode: null,
  name: 'Tornillo M8',
  description: null,
  category_id: 2,
  base_uom_id: 1,
  weight_grams: null,
  length_mm: null,
  width_mm: null,
  height_mm: null,
  status: 'active',
  is_lot_tracked: false,
};

function page(items: unknown[]) {
  return jsonResponse(200, { data: items, meta: { current_page: 1, last_page: 1, per_page: 200, total: items.length } });
}

async function fill(label: string, text: string) {
  const field = await screen.findByRole('textbox', { name: label });

  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.tab();
}

function routes() {
  return {
    'GET /api/v1/auth/me': () => userResponse(operator),
    'GET /api/v1/warehouses': () => page([central, north].map((warehouse) => ({ ...warehouse, address: null, is_active: true }))),
    'GET /api/v1/categories': () => page(categories),
    'GET /api/v1/inventory/stocks': () => page([stock()]),
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MMBE: lista de stock', () => {
  it('parte del depósito del parámetro LGN y muestra físico, reservado, bloqueado y disponible', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MMBE');

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');

    await userEvent.keyboard('{F8}');

    const row = (await screen.findByRole('gridcell', { name: 'TOR-M8' })).closest('tr');

    expect(row).not.toBeNull();
    for (const value of ['CENTRAL', 'A-01-01', 'ALM', '1.250', '200', '50', '1.000', 'UN']) {
      expect(within(row as HTMLElement).getByRole('gridcell', { name: value })).toBeInTheDocument();
    }

    const [first] = api.requestsTo('GET', '/api/v1/inventory/stocks');

    expect(first?.query.get('filter[warehouse_code][0][option]')).toBe('EQ');
    expect(first?.query.get('filter[warehouse_code][0][low]')).toBe('CENTRAL');
    expect(first?.query.get('sort')).toBe('sku');
  });

  it('el SKU y la zona tienen F4; la zona ofrece solo las del depósito de la selección', async () => {
    stubApi({
      ...routes(),
      'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central, north] })),
      'GET /api/v1/warehouses/1/zones': () => page([{ id: 10, warehouse_id: 1, code: 'ALM', name: 'Almacenaje', type: 'storage', is_system: false }]),
      'GET /api/v1/warehouses/2/zones': () => page([{ id: 20, warehouse_id: 2, code: 'PICK', name: 'Picking', type: 'picking', is_system: false }]),
      'GET /api/v1/products': () => page([product]),
    });

    renderRoute('/t/MMBE');
    await fill('Depósito', 'norte');

    screen.getByRole('textbox', { name: 'Zona' }).focus();
    await userEvent.keyboard('{F4}');

    const zones = await screen.findByRole('dialog');

    expect(await within(zones).findByRole('gridcell', { name: 'PICK' })).toBeInTheDocument();
    expect(within(zones).queryByRole('gridcell', { name: 'ALM' })).not.toBeInTheDocument();

    await userEvent.dblClick(within(zones).getByRole('gridcell', { name: 'PICK' }));
    expect(screen.getByRole('textbox', { name: 'Zona' })).toHaveValue('PICK');

    screen.getByRole('textbox', { name: 'SKU' }).focus();
    await userEvent.keyboard('{F4}');

    const products = await screen.findByRole('dialog');

    await userEvent.dblClick(await within(products).findByRole('gridcell', { name: 'TOR-M8' }));
    expect(screen.getByRole('textbox', { name: 'SKU' })).toHaveValue('TOR-M8');
  });

  it('sin depósito en la selección, el F4 de zona ofrece las zonas de todos los depósitos', async () => {
    stubApi({
      ...routes(),
      'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central, north] })),
      'GET /api/v1/warehouses/1/zones': () => page([{ id: 10, warehouse_id: 1, code: 'ALM', name: 'Almacenaje', type: 'storage', is_system: false }]),
      'GET /api/v1/warehouses/2/zones': () => page([{ id: 20, warehouse_id: 2, code: 'PICK', name: 'Picking', type: 'picking', is_system: false }]),
    });

    renderRoute('/t/MMBE');

    (await screen.findByRole('textbox', { name: 'Zona' })).focus();
    await userEvent.keyboard('{F4}');

    const zones = await screen.findByRole('dialog');

    expect(await within(zones).findByRole('gridcell', { name: 'PICK' })).toBeInTheDocument();
    expect(await within(zones).findByRole('gridcell', { name: 'ALM' })).toBeInTheDocument();
  });

  it('envía los criterios de artículo, ubicación, zona, código de barras y categoría', async () => {
    const api = stubApi(routes());

    renderRoute('/t/MMBE');
    await fill('SKU', 'tor*');
    await fill('Código de barras', ' 4006381333931 ');
    await fill('Ubicación', 'a-01-01');
    await fill('Zona', 'alm');
    await fill('Categoría', 'Ferretería / Tornillos');
    await userEvent.keyboard('{F8}');

    expect(await screen.findByRole('gridcell', { name: 'TOR-M8' })).toBeInTheDocument();

    const [first] = api.requestsTo('GET', '/api/v1/inventory/stocks');

    expect(first?.query.has('filter[warehouse_code][0][low]')).toBe(false);
    expect(first?.query.get('filter[sku][0][option]')).toBe('CP');
    expect(first?.query.get('filter[sku][0][low]')).toBe('TOR*');
    expect(first?.query.get('filter[barcode]')).toBe('4006381333931');
    expect(first?.query.get('filter[location_code][0][low]')).toBe('A-01-01');
    expect(first?.query.get('filter[zone_code][0][low]')).toBe('ALM');
    expect(first?.query.getAll('filter[category_id][]')).toEqual(['2']);
  });

  it('doble clic en una existencia abre sus movimientos en MB51 con depósito, SKU y ubicación', async () => {
    stubApi({
      ...routes(),
      'GET /api/v1/inventory/movements': () => jsonResponse(200, { data: [], meta: { path: '', per_page: 50, next_cursor: null, prev_cursor: null } }),
    });

    renderRoute('/t/MMBE');
    await screen.findByRole('textbox', { name: 'SKU' });
    await userEvent.keyboard('{F8}');
    await userEvent.dblClick(await screen.findByRole('gridcell', { name: 'TOR-M8' }));

    expect(await screen.findByRole('textbox', { name: 'Ubicación' })).toHaveValue('A-01-01');
    expect(screen.getByRole('textbox', { name: 'SKU' })).toHaveValue('TOR-M8');
    expect(screen.getByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    expect(screen.getByRole('textbox', { name: 'Código de movimiento' })).toHaveValue('');
  });

  it('F3 vuelve a la selección con los criterios cargados', async () => {
    stubApi(routes());

    renderRoute('/t/MMBE');
    await fill('SKU', 'tor-m8');
    await userEvent.keyboard('{F8}');
    await screen.findByRole('gridcell', { name: 'TOR-M8' });
    await userEvent.keyboard('{F3}');

    expect(await screen.findByRole('textbox', { name: 'SKU' })).toHaveValue('TOR-M8');
  });
});
