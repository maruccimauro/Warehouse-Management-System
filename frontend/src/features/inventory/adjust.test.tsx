import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { central, startDocument, statusBar, stockDocumentRoutes, type } from '@/test/stockDocumentFixtures';

// Pruebas de componente de E3.18 sobre el armazón completo: ajustar stock (MB120).

const supervisor = testUser({ warehouses: [central], permissions: ['inventory.adjust'] });

function routes(post: (request: RecordedRequest) => Response | Promise<Response>) {
  return { ...stockDocumentRoutes(supervisor), 'POST /api/v1/inventory/adjustments': post };
}

// Documento de ajuste con el estado de cada posición: posted lleva la operación.
function adjustment(statuses: readonly ('posted' | 'pending')[]) {
  const pending = statuses.includes('pending');

  return jsonResponse(pending ? 202 : 201, {
    data: {
      id: 5,
      number: '0000000005',
      status: pending ? 'pending_approval' : 'completed',
      items: statuses.map((status, index) => ({
        item_number: index + 1,
        status,
        operation_number: status === 'posted' ? '4900000012' : null,
      })),
    },
  });
}

async function fillRow(row: number, sku: string, location: string, quantity: string) {
  await type(`Artículo ${String(row * 10).padStart(4, '0')}`, sku);
  await type(`Ubicación ${String(row * 10).padStart(4, '0')}`, location);
  await type(`Cantidad ${String(row * 10).padStart(4, '0')}`, quantity);
}

async function chooseHeader(direction: string, reason: string) {
  await userEvent.selectOptions(await screen.findByRole('combobox', { name: 'Dirección' }), direction);
  await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Motivo' }), reason);
}

async function postWithConfirmation() {
  await userEvent.keyboard('{Control>}s{/Control}');

  const dialog = await screen.findByRole('dialog', { name: 'Contabilizar ajuste' });

  await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

  return dialog;
}

const options = (name: string) =>
  within(screen.getByRole('combobox', { name }))
    .getAllByRole('option')
    .map((option) => option.textContent);

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MB120: ajustar stock', () => {
  it('no abre sin el permiso de ajustar', async () => {
    stubApi({ ...routes(() => adjustment(['posted'])), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central] })) });

    renderRoute('/t/MB120');

    const bar = within(await screen.findByRole('contentinfo', { name: 'Barra de estado' }));

    expect(await bar.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Artículo 0010' })).not.toBeInTheDocument();
  });

  it('ofrece los motivos de la dirección y vacía el que deja de corresponder', async () => {
    stubApi(routes(() => adjustment(['posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');

    await chooseHeader('Entrada', 'Sobrante');
    expect(options('Motivo')).toEqual(['Seleccione el motivo', 'Sobrante', 'Corrección']);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dirección' }), 'Salida');

    expect(options('Motivo')).toEqual(['Seleccione el motivo', 'Daño', 'Pérdida', 'Corrección']);
    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: 'Motivo' })).toHaveValue('');
    });

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Motivo' }), 'Corrección');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Dirección' }), 'Entrada');

    expect(screen.getByRole('combobox', { name: 'Motivo' })).toHaveValue('correction');
  });

  it('una salida resume el disponible y contabiliza el documento con su operación', async () => {
    const api = stubApi(routes(() => adjustment(['posted', 'posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');
    await chooseHeader('Salida', 'Daño');
    await startDocument();
    await fillRow(1, '7790001000017', 'a-01-01', '3');
    await fillRow(2, 'ARA-M8', 'A-01-01', '1');

    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar ajuste' });

    expect(dialog).toHaveTextContent('Se contabiliza el ajuste de 2 posiciones en el depósito CENTRAL, con dirección Salida y motivo Daño.');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/TOR-M8 Tornillo M8\s*A-01-01\s*3 UN\s*40 UN/);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Documento de ajuste 0000000005 contabilizado en la operación 4900000012.');
    });

    const [request] = api.requestsTo('POST', '/api/v1/inventory/adjustments');

    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({
      warehouse_id: 1,
      direction: 'out',
      reason_code: 'damage',
      items: [
        { product_id: 3, location_id: 6, quantity: 3 },
        { product_id: 4, location_id: 6, quantity: 1 },
      ],
    });
    // Vuelve a la pantalla inicial con la dirección y el motivo del documento.
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('combobox', { name: 'Dirección' })).toHaveValue('out');
    expect(screen.getByRole('combobox', { name: 'Motivo' })).toHaveValue('damage');
  });

  it('informa las posiciones que esperan aprobación con el número del documento', async () => {
    const responses = [adjustment(['pending']), adjustment(['posted', 'pending'])];

    stubApi(routes(() => responses.shift() ?? adjustment(['posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');
    await chooseHeader('Entrada', 'Sobrante');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', '500');

    const dialog = await postWithConfirmation();

    // Una entrada no muestra disponible: no lo consume.
    expect(within(dialog).queryByText('Disponible en la ubicación')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Documento de ajuste 0000000005: la posición espera aprobación.');
    });

    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', '5');
    await fillRow(2, 'ARA-M8', 'A-01-01', '500');
    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent(
        'Documento de ajuste 0000000005: 1 de 2 posiciones espera aprobación; el resto se contabilizó en la operación 4900000012.',
      );
    });
  });

  it('una entrada no va a una ubicación de sistema y una salida sí', async () => {
    const api = stubApi(routes(() => adjustment(['posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');
    await chooseHeader('Entrada', 'Sobrante');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'DESPACHO', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: El destino es la ubicación de sistema DESPACHO');
    expect(statusBar().getByRole('link', { name: /SYSTEM_LOCATION_NOT_ALLOWED/ })).toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/adjustments')).toHaveLength(0);

    // La dirección es de todo el documento: se cambia en la pantalla inicial.
    await userEvent.keyboard('{F3}');
    await userEvent.click(await screen.findByRole('button', { name: 'Salir sin grabar' }));
    await chooseHeader('Salida', 'Pérdida');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'DESPACHO', '3');
    await postWithConfirmation();

    await waitFor(() => {
      expect(api.requestsTo('POST', '/api/v1/inventory/adjustments')).toHaveLength(1);
    });
    expect(api.requestsTo('POST', '/api/v1/inventory/adjustments')[0]?.body).toMatchObject({ direction: 'out', reason_code: 'loss', items: [{ location_id: 8 }] });
  });

  it('F8 pide la dirección y el motivo, y en la pantalla de trabajo quedan fijos', async () => {
    stubApi(routes(() => adjustment(['posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');
    await screen.findByRole('combobox', { name: 'Dirección' });
    await userEvent.keyboard('{F8}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Dirección');
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });

    await chooseHeader('Salida', 'Daño');
    await startDocument();

    expect(screen.getByRole('combobox', { name: 'Dirección' })).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Motivo' })).toBeDisabled();
  });

  it('marca la posición sin stock y reenvía la corrección con la misma clave', async () => {
    const responses = [
      problemResponse(422, 'INSUFFICIENT_STOCK', {
        detail: 'El artículo TOR-M8 tiene 40 unidades disponibles en la ubicación A-01-01 y la operación pide 45.',
        context: { item: 10, requested: 45, quantity_available: 40 },
      }),
      adjustment(['posted']),
    ];
    const api = stubApi(routes(() => responses.shift() ?? adjustment(['posted'])), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB120');
    await chooseHeader('Salida', 'Pérdida');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', '45');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: El artículo TOR-M8 tiene 40 unidades disponibles');
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('aria-invalid', 'true');

    await type('Cantidad 0010', '40');
    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Documento de ajuste 0000000005 contabilizado');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/adjustments');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });
});
