import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AuthenticatedUser } from '@/features/auth/authApi';
import { jsonResponse, userResponse, type RecordedRequest } from '@/test/fakeApi';

// Datos y ayudas de las pruebas de los documentos de stock (LT10, MB120, MB1C): artículos,
// ubicaciones y existencias del depósito CENTRAL, y la escritura en la tabla de posiciones.

export const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };

export const products = [
  { id: 3, sku: 'TOR-M8', barcode: '7790001000017', name: 'Tornillo M8', base_uom_id: 1 },
  { id: 4, sku: 'ARA-M8', barcode: null, name: 'Arandela M8', base_uom_id: 1 },
].map((product) => ({
  description: null,
  category_id: null,
  weight_grams: null,
  length_mm: null,
  width_mm: null,
  height_mm: null,
  status: 'active',
  is_lot_tracked: false,
  ...product,
}));

export function location(id: number, code: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    warehouse_id: 1,
    zone_id: 10,
    code,
    aisle: null,
    rack: null,
    level: null,
    position: null,
    status: 'active',
    status_reason: null,
    max_units: null,
    system_role: null,
    is_system: false,
    ...overrides,
  };
}

export const zones = [
  { id: 10, warehouse_id: 1, code: 'ALM', name: 'Almacenaje', type: 'storage', is_system: false },
  { id: 11, warehouse_id: 1, code: 'PICK', name: 'Picking', type: 'picking', is_system: false },
];

export const locations = [
  location(6, 'A-01-01'),
  location(7, 'B-02-01'),
  location(8, 'DESPACHO', { is_system: true, system_role: 'dispatch' }),
  location(9, 'P-01-01', { zone_id: 11 }),
];

export function page(items: unknown[]) {
  return jsonResponse(200, { data: items, meta: { current_page: 1, last_page: 1, per_page: 200, total: items.length } });
}

export function selectionLow(request: RecordedRequest, field: string): string | null {
  return request.query.get(`filter[${field}][0][low]`);
}

export function stock(productId: number, locationId: number, available: number) {
  return {
    id: productId * 100 + locationId,
    warehouse_id: 1,
    warehouse_code: 'CENTRAL',
    product_id: productId,
    sku: null,
    product_name: null,
    base_uom_code: 'UN',
    location_id: locationId,
    location_code: null,
    zone_id: 10,
    zone_code: 'ALM',
    quantity_on_hand: available,
    quantity_reserved: 0,
    quantity_blocked: 0,
    quantity_available: available,
    last_movement_at: null,
  };
}

// Lecturas que hace un documento de stock: sesión, depósito, unidades, artículos por SKU o
// código de barras, ubicaciones por código y existencias para el disponible del resumen.
export function stockDocumentRoutes(user: AuthenticatedUser) {
  return {
    'GET /api/v1/auth/me': () => userResponse(user),
    'GET /api/v1/warehouses': () => page([{ ...central, address: null, is_active: true }]),
    'GET /api/v1/warehouses/1/zones': () => page(zones),
    'GET /api/v1/units': () => page([{ id: 1, code: 'UN', name: 'Unidad' }]),
    'GET /api/v1/products': (request: RecordedRequest) => {
      const sku = selectionLow(request, 'sku');
      const barcode = request.query.get('filter[barcode]');

      return page(products.filter((product) => (sku !== null ? product.sku === sku : product.barcode === barcode)));
    },
    'GET /api/v1/warehouses/1/locations': (request: RecordedRequest) => page(locations.filter((candidate) => candidate.code === selectionLow(request, 'code'))),
    'GET /api/v1/inventory/stocks': () => page([stock(3, 6, 40), stock(4, 6, 5)]),
  };
}

export function statusBar() {
  return within(screen.getByRole('contentinfo', { name: 'Barra de estado' }));
}

export async function type(name: string, text: string) {
  const field = await screen.findByRole('textbox', { name });

  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.tab();
}

// F8 en la pantalla inicial del documento: pasa a la pantalla de trabajo con sus posiciones.
export async function startDocument() {
  await screen.findByRole('textbox', { name: 'Depósito' });
  await userEvent.keyboard('{F8}');
  await screen.findByRole('grid', { name: 'Posiciones' });
}
