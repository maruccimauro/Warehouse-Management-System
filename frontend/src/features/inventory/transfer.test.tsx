import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';

// Pruebas de componente de E3.17 sobre el armazón completo: transferir stock (LT10).

const central = { id: 1, code: 'CENTRAL', name: 'Depósito central' };
const operator = testUser({ warehouses: [central], permissions: ['inventory.transfer'] });

const products = [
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

function location(id: number, code: string, overrides: Record<string, unknown> = {}) {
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

const locations = [location(6, 'A-01-01'), location(7, 'B-02-01'), location(8, 'DESPACHO', { is_system: true, system_role: 'dispatch' })];

function page(items: unknown[]) {
  return jsonResponse(200, { data: items, meta: { current_page: 1, last_page: 1, per_page: 200, total: items.length } });
}

function selectionLow(request: RecordedRequest, field: string): string | null {
  return request.query.get(`filter[${field}][0][low]`);
}

function stock(productId: number, locationId: number, available: number) {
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

function routes(post: (request: RecordedRequest) => Response | Promise<Response>) {
  return {
    'GET /api/v1/auth/me': () => userResponse(operator),
    'GET /api/v1/warehouses': () => page([{ ...central, address: null, is_active: true }]),
    'GET /api/v1/warehouses/1/zones': () => page([]),
    'GET /api/v1/units': () => page([{ id: 1, code: 'UN', name: 'Unidad' }]),
    'GET /api/v1/products': (request: RecordedRequest) => {
      const sku = selectionLow(request, 'sku');
      const barcode = request.query.get('filter[barcode]');

      return page(products.filter((product) => (sku !== null ? product.sku === sku : product.barcode === barcode)));
    },
    'GET /api/v1/warehouses/1/locations': (request: RecordedRequest) => page(locations.filter((candidate) => candidate.code === selectionLow(request, 'code'))),
    'GET /api/v1/inventory/stocks': () => page([stock(3, 6, 40), stock(4, 6, 5)]),
    'POST /api/v1/inventory/transfers': post,
  };
}

const posted = () => jsonResponse(201, { data: { id: 9, number: '4900000009' } });

function statusBar() {
  return within(screen.getByRole('contentinfo', { name: 'Barra de estado' }));
}

async function type(name: string, text: string) {
  const field = await screen.findByRole('textbox', { name });

  await userEvent.clear(field);
  await userEvent.type(field, text);
  await userEvent.tab();
}

async function fillRow(row: number, sku: string, from: string, to: string, quantity: string) {
  await type(`SKU ${String(row)}`, sku);
  await type(`Ubicación de origen ${String(row)}`, from);
  await type(`Ubicación de destino ${String(row)}`, to);
  await type(`Cantidad ${String(row)}`, quantity);
}

async function postWithConfirmation() {
  await userEvent.keyboard('{Control>}s{/Control}');

  const dialog = await screen.findByRole('dialog', { name: 'Contabilizar transferencia' });

  await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

  return dialog;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LT10: transferir stock', () => {
  it('no abre sin el permiso de transferir', async () => {
    stubApi({ ...routes(posted), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central] })) });

    renderRoute('/t/LT10');

    const bar = within(await screen.findByRole('contentinfo', { name: 'Barra de estado' }));

    expect(await bar.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'SKU 1' })).not.toBeInTheDocument();
  });

  it('resume las posiciones con el disponible, contabiliza con clave y deja el documento vacío', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    await fillRow(1, '7790001000017', 'a-01-01', 'b-02-01', '30');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar posición' }));
    await fillRow(2, 'ara-m8', 'A-01-01', 'B-02-01', '5');

    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar transferencia' });

    expect(dialog).toHaveTextContent('Se contabiliza la transferencia de 2 posiciones en el depósito CENTRAL.');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/TOR-M8 Tornillo M8\s*A-01-01\s*B-02-01\s*30 UN\s*40 UN/);
    // El código de barras quedó resuelto a su SKU en la tabla.
    expect(screen.getByRole('textbox', { name: 'SKU 1' })).toHaveValue('TOR-M8');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });

    const [request] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({
      warehouse_id: 1,
      items: [
        { product_id: 3, from_location_id: 6, to_location_id: 7, quantity: 30 },
        { product_id: 4, from_location_id: 6, to_location_id: 7, quantity: 5 },
      ],
    });
    expect(screen.getByRole('textbox', { name: 'SKU 1' })).toHaveValue('');
    expect(screen.queryByRole('textbox', { name: 'SKU 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
  });

  it('informa la posición de un artículo inexistente y no envía nada', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar posición' }));
    await fillRow(2, 'NO-EXISTE', 'A-01-01', 'B-02-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 2: El artículo NO-EXISTE no existe.');
    expect(screen.getAllByRole('row')[2]).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('rechaza en la pantalla el mismo origen y destino y un destino de sistema', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'A-01-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 1: Transfiere de la ubicación A-01-01 a sí misma.');

    await type('Ubicación de destino 1', 'DESPACHO');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 1: El destino es la ubicación de sistema DESPACHO');
    });
    expect(statusBar().getByRole('link', { name: /SYSTEM_LOCATION_NOT_ALLOWED/ })).toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('pide completar la posición y una cantidad entera', async () => {
    stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await type('SKU 1', 'TOR-M8');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 1: Ubicación de origen: complete este campo.');

    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '2,5');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 1: Cantidad: ingrese un número entero mayor que cero.');
    });
  });

  it('cancelar el resumen no contabiliza y conserva lo cargado', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar transferencia' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('No se contabilizó la transferencia.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad 1' })).toHaveValue('3');
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('marca la posición que el servidor rechaza y reenvía la corrección con la misma clave', async () => {
    const responses = [
      problemResponse(422, 'INSUFFICIENT_STOCK', {
        detail: 'El artículo TOR-M8 tiene 40 unidades disponibles en la ubicación A-01-01 y la operación pide 45.',
        context: { item: 1, requested: 45, quantity_available: 40 },
      }),
      posted(),
    ];
    const api = stubApi(routes(() => responses.shift() ?? posted()), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '45');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent(
      'Posición 1: El artículo TOR-M8 tiene 40 unidades disponibles en la ubicación A-01-01 y la operación pide 45.',
    );
    expect(statusBar().getByRole('link', { name: /INSUFFICIENT_STOCK/ })).toBeInTheDocument();
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('aria-invalid', 'true');

    await type('Cantidad 1', '40');
    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('marca la posición repetida que informa la validación del servidor', async () => {
    stubApi(
      routes(() =>
        problemResponse(422, 'VALIDATION_FAILED', {
          errors: { 'items.1': ['La posición 2 mueve el mismo artículo en la misma ubicación que la posición 1: cada existencia se mueve en una sola posición.'] },
        }),
      ),
      { parameters: { LGN: 'CENTRAL' }, favorites: [] },
    );

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar posición' }));
    await fillRow(2, 'TOR-M8', 'A-01-01', 'B-02-01', '4');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Error: La posición 2 mueve el mismo artículo');
    expect(screen.getAllByRole('row')[2]).toHaveAttribute('aria-invalid', 'true');
  });

  it('sin respuesta del servidor fija los datos y el reenvío usa la misma clave', async () => {
    const responses: (() => Response)[] = [
      () => {
        throw new TypeError('Failed to fetch');
      },
      posted,
    ];
    const api = stubApi(routes(() => (responses.shift() ?? posted)()), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('No se recibió respuesta del servidor y no se sabe si el documento se contabilizó.');
    expect(screen.getByText(/Hay un envío sin respuesta/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Cantidad 1' })).toHaveAttribute('readonly');
    expect(screen.getByRole('button', { name: 'Agregar posición' })).toBeDisabled();

    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
    expect(screen.getByRole('textbox', { name: 'Cantidad 1' })).not.toHaveAttribute('readonly');
  });

  it('una nueva transferencia lleva otra clave', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();
    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();

    await waitFor(() => {
      expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(2);
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(second?.headers.get('Idempotency-Key')).not.toBe(first?.headers.get('Idempotency-Key'));
  });
});
