import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inboxMessageLink } from '@/features/inbox/inboxMessages';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse } from '@/test/fakeApi';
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
  // La primera pantalla del archivo carga el chunk diferido: con la suite completa en paralelo
  // puede pasar el segundo que findBy espera por defecto.
  const field = await screen.findByRole('textbox', { name: label }, { timeout: 5000 });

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

function request(overrides: Record<string, unknown> = {}) {
  return {
    adjustment_id: 7,
    adjustment_number: '5100000007',
    direction: 'out',
    reason_code: 'damage',
    notes: null,
    created_by: 4,
    created_by_username: 'JPEREZ',
    created_at: '2026-12-03T12:00:00.000000Z',
    warehouse_id: 1,
    warehouse_code: 'CENTRAL',
    item_number: 20,
    product_id: 3,
    sku: 'TOR-M8',
    product_name: 'Tornillo M8',
    base_uom_code: 'UN',
    location_id: 6,
    location_code: 'B-01-01',
    quantity: 30,
    quantity_available: 100,
    approval_threshold: 10,
    status: 'pending',
    operation_id: null,
    operation_number: null,
    decided_by: null,
    decided_by_username: null,
    decided_at: null,
    decision_notes: null,
    ...overrides,
  };
}

const approver = testUser({ id: 5, username: 'MGOMEZ', warehouses: [central], permissions: ['inventory.adjust.approve'] });

const decided = {
  ...adjustment,
  items: [item({ item_number: 20, status: 'approved', operation_id: 12, operation_number: '4900000012', decided_by: 5, decided_by_username: 'MGOMEZ' })],
};

function requestRoutes(rows: unknown[] = [request(), request({ item_number: 30, sku: 'TUE-M8', location_code: 'A-01-01', quantity: 20, quantity_available: 50 })]) {
  return {
    ...routes(),
    'GET /api/v1/auth/me': () => userResponse(approver),
    'GET /api/v1/inventory/adjustment-items': () => page(rows),
    'POST /api/v1/inventory/adjustments/7/approve': () => jsonResponse(200, { data: decided }),
    'POST /api/v1/inventory/adjustments/7/reject': () => jsonResponse(200, { data: decided }),
  };
}

async function openRequests() {
  renderRoute('/t/MB121');
  await screen.findByRole('textbox', { name: 'Estado de la posición' });
  await userEvent.keyboard('{F8}');
}

async function selectRow(location: string) {
  const row = (await screen.findByRole('gridcell', { name: location })).closest('tr') as HTMLElement;

  await userEvent.click(within(row).getByRole('checkbox', { name: 'Seleccionar fila' }));
}

describe('MB121: lista de solicitudes de ajuste', () => {
  it('parte del LGN y de las pendientes, lista una fila por posición y sin el permiso no ofrece decidir', async () => {
    const api = stubApi({ ...requestRoutes(), 'GET /api/v1/auth/me': () => userResponse(operator) }, { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB121');

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    expect(screen.getByRole('textbox', { name: 'Estado de la posición' })).toHaveValue('pending');
    await userEvent.keyboard('{F8}');

    const row = (await screen.findByRole('gridcell', { name: 'B-01-01' })).closest('tr') as HTMLElement;

    for (const value of ['0020', 'Pendiente', 'Salida', 'Daño', 'TOR-M8', '30', '100', 'JPEREZ']) {
      expect(within(row).getAllByRole('gridcell', { name: value }).length).toBeGreaterThan(0);
    }
    expect(within(row).getByRole('link', { name: '5100000007' })).toHaveAttribute('href', '/t/MB123?adjustment=5100000007');
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument();

    const [list] = api.requestsTo('GET', '/api/v1/inventory/adjustment-items');

    expect(list?.query.get('filter[warehouse_code][0][low]')).toBe('CENTRAL');
    expect(list?.query.get('filter[status][0][low]')).toBe('pending');
  });

  it('sin criterio de estado pide todas las solicitudes', async () => {
    const api = stubApi(requestRoutes());

    renderRoute('/t/MB121');
    await userEvent.clear(await screen.findByRole('textbox', { name: 'Estado de la posición' }));
    await userEvent.keyboard('{F8}');
    await screen.findByRole('gridcell', { name: 'B-01-01' });

    const [list] = api.requestsTo('GET', '/api/v1/inventory/adjustment-items');

    expect(list?.query.get('filter[status]')).toBe('');
  });

  it('aprueba las posiciones seleccionadas de un documento y lo informa con la operación', async () => {
    const api = stubApi(requestRoutes());

    await openRequests();
    await selectRow('B-01-01');
    await selectRow('A-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));

    const dialog = await screen.findByRole('dialog', { name: 'Aprobar posiciones' });

    expect(within(dialog).getByText(/Se aprueban y se contabilizan 2 posiciones del documento de ajuste 5100000007/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aprobar' }));

    expect(await screen.findByText(/Documento de ajuste 5100000007: 2 posiciones aprobadas y contabilizadas en la operación 4900000012\./)).toBeInTheDocument();

    const [post] = api.requestsTo('POST', '/api/v1/inventory/adjustments/7/approve');

    expect(post?.body).toEqual({ items: [20, 30] });
  });

  it('rechaza solo con un motivo, que envía en notes', async () => {
    const api = stubApi(requestRoutes());

    await openRequests();
    await selectRow('B-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }));

    const dialog = await screen.findByRole('dialog', { name: 'Rechazar posiciones' });
    const confirm = within(dialog).getByRole('button', { name: 'Rechazar' });

    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Notas de la decisión/ }), 'Conteo mal hecho');
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);

    expect(await screen.findByText('Documento de ajuste 5100000007: posición rechazada.')).toBeInTheDocument();

    const [post] = api.requestsTo('POST', '/api/v1/inventory/adjustments/7/reject');

    expect(post?.body).toEqual({ items: [20], notes: 'Conteo mal hecho' });
  });

  it('no decide posiciones de varios documentos, propias, ya decididas ni sin selección', async () => {
    const api = stubApi(
      requestRoutes([
        request(),
        request({ adjustment_id: 8, adjustment_number: '5100000008', location_code: 'C-01-01' }),
        request({ adjustment_id: 9, adjustment_number: '5100000009', location_code: 'D-01-01', created_by: 5 }),
        request({ adjustment_id: 10, adjustment_number: '5100000010', location_code: 'E-01-01', status: 'rejected' }),
      ]),
    );

    await openRequests();
    await screen.findByRole('gridcell', { name: 'B-01-01' });

    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText(/Seleccione las posiciones que quiere aprobar o rechazar\./)).toBeInTheDocument();

    await selectRow('B-01-01');
    await selectRow('C-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText(/son de varios documentos de ajuste/)).toBeInTheDocument();

    await selectRow('B-01-01');
    await selectRow('C-01-01');
    await selectRow('D-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(await screen.findByText(/El documento de ajuste 5100000009 es suyo/)).toBeInTheDocument();

    await selectRow('D-01-01');
    await selectRow('E-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText(/La posición 0020 del documento de ajuste 5100000010 ya no está pendiente/)).toBeInTheDocument();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/adjustments/7/approve')).toHaveLength(0);
  });

  it('informa la posición que el servidor rechaza al aprobar, sin decidir ninguna', async () => {
    stubApi({
      ...requestRoutes(),
      'POST /api/v1/inventory/adjustments/7/approve': () =>
        problemResponse(422, 'INSUFFICIENT_STOCK', {
          detail: 'El artículo TOR-M8 tiene 5 unidades disponibles en la ubicación B-01-01 y la operación pide 30.',
          context: { item: 20 },
        }),
    });

    await openRequests();
    await selectRow('B-01-01');
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Aprobar posiciones' })).getByRole('button', { name: 'Aprobar' }));

    expect(await screen.findByText(/Posición 0020 del documento de ajuste 5100000007: El artículo TOR-M8 tiene 5 unidades disponibles/)).toBeInTheDocument();
  });

  it('el aviso de la bandeja abre la lista con las posiciones pendientes del documento', async () => {
    const api = stubApi(requestRoutes());

    expect(
      inboxMessageLink({
        id: 1,
        type: 'inventory.adjustment_pending_approval',
        parameters: { number: '5100000007', warehouse: 'CENTRAL', items: 2 },
        subject: { type: 'stock_adjustment', id: 7 },
        read_at: null,
        archived_at: null,
        created_at: '2026-12-03T12:00:00.000000Z',
      }),
    ).toBe('/t/MB121?adjustment=5100000007');

    renderRoute('/t/MB121?adjustment=5100000007');

    expect(await screen.findByRole('gridcell', { name: 'B-01-01' })).toBeInTheDocument();

    const [list] = api.requestsTo('GET', '/api/v1/inventory/adjustment-items');

    expect(list?.query.get('filter[adjustment_number][0][low]')).toBe('5100000007');
    expect(list?.query.get('filter[status][0][low]')).toBe('pending');
    expect(list?.query.get('filter[warehouse_code][0][low]')).toBeNull();
  });
});
