import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { central, startDocument, statusBar, stockDocumentRoutes, type } from '@/test/stockDocumentFixtures';

// Pruebas de componente de E3.18 sobre el armazón completo: cargar stock inicial (MB1C).

const lead = testUser({ warehouses: [central], permissions: ['inventory.initial_load'] });

function routes(post: (request: RecordedRequest) => Response | Promise<Response>) {
  return { ...stockDocumentRoutes(lead), 'POST /api/v1/inventory/initial-loads': post };
}

const posted = () => jsonResponse(201, { data: { id: 11, number: '4900000011' } });

async function fillRow(row: number, sku: string, location: string, quantity: string) {
  await type(`Artículo ${String(row * 10).padStart(4, '0')}`, sku);
  await type(`Ubicación ${String(row * 10).padStart(4, '0')}`, location);
  await type(`Cantidad ${String(row * 10).padStart(4, '0')}`, quantity);
}

// Pantalla inicial: el depósito viene del parámetro LGN; la zona se elige.
async function startLoad(zone = 'ALM') {
  await type('Zona', zone);
  await startDocument();
}

async function postWithConfirmation() {
  await userEvent.keyboard('{Control>}s{/Control}');

  const dialog = await screen.findByRole('dialog', { name: 'Contabilizar carga inicial' });

  await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

  return dialog;
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MB1C: cargar stock inicial', () => {
  it('no abre sin el permiso de carga inicial', async () => {
    stubApi({ ...routes(posted), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central], permissions: ['inventory.adjust'] })) });

    renderRoute('/t/MB1C');

    const bar = within(await screen.findByRole('contentinfo', { name: 'Barra de estado' }));

    expect(await bar.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Artículo 0010' })).not.toBeInTheDocument();
  });

  it('avisa que no pide aprobación, resume y contabiliza la carga con su operación', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB1C');

    expect(await screen.findByText(/sin umbral de aprobación, y queda auditada/)).toBeInTheDocument();
    await startLoad();

    await fillRow(1, '7790001000017', 'a-01-01', '500');
    await fillRow(2, 'ARA-M8', 'B-02-01', '200');
    await type('Notas', 'Recuento del 30/11');

    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar carga inicial' });

    expect(dialog).toHaveTextContent('Se contabiliza la carga inicial de 2 posiciones en el depósito CENTRAL.');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/TOR-M8 Tornillo M8\s*A-01-01\s*500 UN$/);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000011 contabilizada.');
    });

    const [request] = api.requestsTo('POST', '/api/v1/inventory/initial-loads');

    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({
      warehouse_id: 1,
      notes: 'Recuento del 30/11',
      items: [
        { product_id: 3, location_id: 6, quantity: 500 },
        { product_id: 4, location_id: 7, quantity: 200 },
      ],
    });
    // Vuelve a la pantalla inicial con depósito y zona; F8 abre un documento vacío, sin notas.
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('textbox', { name: 'Zona' })).toHaveValue('ALM');
    await startDocument();
    expect(screen.getByRole('textbox', { name: 'Artículo 0010' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Notas' })).toHaveValue('');
  });

  it('F8 pide la zona y una ubicación de otra zona se rechaza', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB1C');
    await screen.findByRole('textbox', { name: 'Zona' });
    await userEvent.keyboard('{F8}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Zona');
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });

    await startLoad();
    expect(screen.getByRole('textbox', { name: 'Zona' })).toBeDisabled();

    await fillRow(1, 'TOR-M8', 'P-01-01', '10');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: La ubicación P-01-01 no es de la zona ALM del documento.');
    expect(statusBar().getByRole('link', { name: /LOCATION_NOT_IN_ZONE/ })).toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/initial-loads')).toHaveLength(0);
  });

  it('rechaza en la pantalla una ubicación de sistema', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB1C');
    await startLoad();
    await fillRow(1, 'TOR-M8', 'DESPACHO', '10');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: El destino es la ubicación de sistema DESPACHO');
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/initial-loads')).toHaveLength(0);
  });

  it('informa el rechazo del servidor y reenvía la corrección con la misma clave', async () => {
    const responses = [
      problemResponse(422, 'LOCATION_CAPACITY_EXCEEDED', {
        detail: 'La ubicación A-01-01 admite 100 unidades: tiene 0 y la operación agrega 500.',
      }),
      posted(),
    ];
    const api = stubApi(routes(() => responses.shift() ?? posted()), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/MB1C');
    await startLoad();
    await fillRow(1, 'TOR-M8', 'A-01-01', '500');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('La ubicación A-01-01 admite 100 unidades');

    await type('Cantidad 0010', '100');
    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000011 contabilizada.');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/initial-loads');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });
});
