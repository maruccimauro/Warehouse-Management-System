import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { central, page, statusBar, stockDocumentRoutes, type } from '@/test/stockDocumentFixtures';

// Pruebas de componente de E3.20 sobre el armazón completo: bloquear o desbloquear stock (MB130).

const supervisor = testUser({ warehouses: [central], permissions: ['inventory.block'] });

function block(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    stock_id: 306,
    warehouse_id: 1,
    product_id: 3,
    sku: 'TOR-M8',
    location_id: 6,
    location_code: 'A-01-01',
    quantity: 8,
    quantity_released: 0,
    quantity_remaining: 8,
    reason_code: 'quarantine',
    notes: null,
    status: 'active',
    created_by: 4,
    created_at: '2026-11-29T12:00:00.000000Z',
    released_by: null,
    released_at: null,
    ...overrides,
  };
}

const activeBlocks = [block(15), block(16, { quantity: 5, quantity_released: 2, quantity_remaining: 3, reason_code: 'damage_review', notes: 'Caja aplastada' })];

function routes(extra: Record<string, (request: RecordedRequest) => Response | Promise<Response>> = {}) {
  return {
    ...stockDocumentRoutes(supervisor),
    'GET /api/v1/inventory/blocks': () => page(activeBlocks),
    'POST /api/v1/inventory/blocks': () => jsonResponse(201, { data: [block(21), block(22, { product_id: 4, sku: 'ARA-M8' })] }),
    'POST /api/v1/inventory/blocks/release': () => jsonResponse(200, { data: [block(16, { quantity_released: 3, quantity_remaining: 2 })] }),
    ...extra,
  };
}

async function start(action: 'Bloquear' | 'Desbloquear', reason?: string) {
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Acción' }), action);

  if (reason !== undefined) {
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Motivo propuesto' }), reason);
  }

  await userEvent.keyboard('{F8}');
}

async function openSummary(title: string) {
  await userEvent.keyboard('{Control>}s{/Control}');

  return screen.findByRole('dialog', { name: title });
}

async function confirmWith(title: string, button: string) {
  await userEvent.click(within(await openSummary(title)).getByRole('button', { name: button }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MB130: bloquear stock', () => {
  it('bloquea varias posiciones con el motivo propuesto o el de la fila y sus notas', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Bloquear', 'Cuarentena');

    await type('Artículo 0010', 'TOR-M8');
    await type('Ubicación 0010', 'A-01-01');
    await type('Cantidad 0010', '3');
    await type('Artículo 0020', 'ARA-M8');
    await type('Ubicación 0020', 'A-01-01');
    await type('Cantidad 0020', '2');
    // La fila nueva toma el motivo propuesto; la 0020 lo cambia y explica con notas.
    expect(screen.getByRole('combobox', { name: 'Motivo 0010' })).toHaveValue('quarantine');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Motivo 0020' }), 'Revisión de daño');
    await type('Notas 0020', 'Caja aplastada');

    const dialog = await openSummary('Bloquear stock');

    expect(dialog).toHaveTextContent('Se bloquean 2 posiciones en el depósito CENTRAL.');
    expect(within(dialog).getAllByRole('row')[2]).toHaveTextContent(/ARA-M8 Arandela M8\s*A-01-01\s*2 UN\s*5 UN\s*Revisión de daño\s*Caja aplastada/);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bloquear' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Bloqueos 21, 22 grabados.');
    });

    const [request] = api.requestsTo('POST', '/api/v1/inventory/blocks');

    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({
      warehouse_id: 1,
      items: [
        { product_id: 3, location_id: 6, quantity: 3, reason_code: 'quarantine' },
        { product_id: 4, location_id: 6, quantity: 2, reason_code: 'damage_review', notes: 'Caja aplastada' },
      ],
    });
  });

  it('exige las notas con el motivo Otro y no envía nada', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Bloquear', 'Otro');
    await type('Artículo 0010', 'TOR-M8');
    await type('Ubicación 0010', 'A-01-01');
    await type('Cantidad 0010', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 0010: Con el motivo Otro, las notas explican el bloqueo.');
    });
    expect(api.requestsTo('POST', '/api/v1/inventory/blocks')).toHaveLength(0);
  });

  it('no bloquea ninguna posición si el servidor rechaza una, y la marca con lo cargado', async () => {
    stubApi(
      routes({
        'POST /api/v1/inventory/blocks': () =>
          problemResponse(422, 'INSUFFICIENT_STOCK', { detail: 'Disponible de ARA-M8 en A-01-01: 5; la operación pide 9.', context: { item: 20 } }),
      }),
      { parameters: { LGN: 'CENTRAL' }, favorites: [] },
    );

    renderRoute('/t/MB130');
    await start('Bloquear', 'Cuarentena');
    await type('Artículo 0010', 'TOR-M8');
    await type('Ubicación 0010', 'A-01-01');
    await type('Cantidad 0010', '3');
    await type('Artículo 0020', 'ARA-M8');
    await type('Ubicación 0020', 'A-01-01');
    await type('Cantidad 0020', '9');
    await confirmWith('Bloquear stock', 'Bloquear');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 0020: Disponible de ARA-M8 en A-01-01: 5; la operación pide 9.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad 0010' })).toHaveValue('3');
  });

  it('pide el motivo propuesto solo para bloquear', async () => {
    stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Acción' }), 'Desbloquear');

    expect(screen.getByRole('combobox', { name: 'Motivo propuesto' })).toBeDisabled();
  });
});

describe('MB130: desbloquear stock', () => {
  it('lista los bloqueos activos y desbloquea los que tienen cantidad', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Desbloquear');

    const grid = await screen.findByRole('grid', { name: 'Bloqueos activos' });

    expect(within(grid).getAllByRole('textbox', { name: /^Cantidad a desbloquear/ })).toHaveLength(2);
    await type('Cantidad a desbloquear 16', '1');

    const dialog = await openSummary('Desbloquear stock');

    expect(dialog).toHaveTextContent('Se desbloquea stock de 1 bloqueo en el depósito CENTRAL');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/16\s*TOR-M8\s*A-01-01\s*Revisión de daño\s*1\s*2/);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Se desbloqueó stock del bloqueo 16.');
    });
    expect(api.requestsTo('POST', '/api/v1/inventory/blocks/release')[0]?.body).toEqual({ warehouse_id: 1, items: [{ block_id: 16, quantity: 1 }] });
  });

  it('completa cada bloqueo con lo pendiente con Desbloquear todo lo pendiente', async () => {
    stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Desbloquear');
    await screen.findByRole('grid', { name: 'Bloqueos activos' });
    await userEvent.click(screen.getByRole('button', { name: 'Desbloquear todo lo pendiente' }));

    expect(screen.getByRole('textbox', { name: 'Cantidad a desbloquear 15' })).toHaveValue('8');
    expect(screen.getByRole('textbox', { name: 'Cantidad a desbloquear 16' })).toHaveValue('3');
  });

  it('avisa y no envía nada si no se ingresó ninguna cantidad', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Desbloquear');
    await screen.findByRole('grid', { name: 'Bloqueos activos' });
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('No se ingresó ninguna cantidad para desbloquear');
    });
    expect(api.requestsTo('POST', '/api/v1/inventory/blocks/release')).toHaveLength(0);
  });

  it('rechaza en la pantalla una cantidad mayor que lo pendiente', async () => {
    const api = stubApi(routes(), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB130');
    await start('Desbloquear');
    await type('Cantidad a desbloquear 16', '4');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Bloqueo 16: Desbloquea 4 y el bloqueo tiene 3 pendientes.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad a desbloquear 16' })).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/blocks/release')).toHaveLength(0);
  });

  it('marca el bloqueo que otro usuario ya desbloqueó, sin desbloquear ninguno', async () => {
    stubApi(
      routes({
        'POST /api/v1/inventory/blocks/release': () =>
          problemResponse(409, 'STOCK_BLOCK_NOT_ACTIVE', { detail: 'El bloqueo 16 ya se liberó por completo: no le queda cantidad bloqueada.', context: { item: 20, block_id: 16 } }),
      }),
      { parameters: { LGN: 'CENTRAL' }, favorites: [] },
    );

    renderRoute('/t/MB130');
    await start('Desbloquear');
    await type('Cantidad a desbloquear 15', '2');
    await type('Cantidad a desbloquear 16', '3');
    await confirmWith('Desbloquear stock', 'Desbloquear');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('El bloqueo 16 ya se liberó por completo');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad a desbloquear 16' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: 'Cantidad a desbloquear 15' })).toHaveValue('2');
  });

  it('no abre sin el permiso de bloquear', async () => {
    stubApi({ ...routes(), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central] })) });

    renderRoute('/t/MB130');

    const bar = within(await screen.findByRole('contentinfo', { name: 'Barra de estado' }));

    expect(await bar.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Acción' })).not.toBeInTheDocument();
  });
});
