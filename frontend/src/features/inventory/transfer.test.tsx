import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { central, startDocument, statusBar, stockDocumentRoutes, type } from '@/test/stockDocumentFixtures';

// Pruebas de componente de E3.17 sobre el armazón completo: transferir stock (LT10).

const operator = testUser({ warehouses: [central], permissions: ['inventory.transfer'] });

function routes(post: (request: RecordedRequest) => Response | Promise<Response>) {
  return { ...stockDocumentRoutes(operator), 'POST /api/v1/inventory/transfers': post };
}

const posted = () => jsonResponse(201, { data: { id: 9, number: '4900000009' } });

async function fillRow(row: number, sku: string, from: string, to: string, quantity: string) {
  await type(`Artículo ${String(row * 10).padStart(4, '0')}`, sku);
  await type(`Ubicación de origen ${String(row * 10).padStart(4, '0')}`, from);
  await type(`Ubicación de destino ${String(row * 10).padStart(4, '0')}`, to);
  await type(`Cantidad ${String(row * 10).padStart(4, '0')}`, quantity);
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
    expect(screen.queryByRole('textbox', { name: 'Artículo 0010' })).not.toBeInTheDocument();
  });

  it('resume las posiciones con el disponible, contabiliza con clave y deja el documento vacío', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();

    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    await fillRow(1, '7790001000017', 'a-01-01', 'b-02-01', '30');
    await fillRow(2, 'ara-m8', 'A-01-01', 'B-02-01', '5');

    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar transferencia' });

    expect(dialog).toHaveTextContent('Se contabiliza la transferencia de 2 posiciones en el depósito CENTRAL.');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/TOR-M8 Tornillo M8\s*A-01-01\s*B-02-01\s*30 UN\s*40 UN/);
    // El código de barras quedó resuelto a su SKU en la tabla.
    expect(screen.getByRole('textbox', { name: 'Artículo 0010' })).toHaveValue('TOR-M8');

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
    // Vuelve a la pantalla inicial con el depósito; F8 abre un documento vacío.
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('textbox', { name: 'Depósito' })).toHaveValue('CENTRAL');
    await startDocument();
    expect(screen.getByRole('textbox', { name: 'Artículo 0010' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Artículo 0020' })).toHaveValue('');
  });

  it('muestra diez posiciones, habilita cada una al completar la anterior y completa descripción y unidad', async () => {
    stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();

    const grid = await screen.findByRole('grid', { name: 'Posiciones' });

    expect(within(grid).getByRole('textbox', { name: 'Artículo 0100' })).toBeDisabled();
    expect(within(grid).queryByRole('textbox', { name: 'Artículo 0110' })).not.toBeInTheDocument();
    expect(within(grid).queryByRole('button', { name: 'Agregar posición' })).not.toBeInTheDocument();
    expect(within(grid).getByRole('textbox', { name: 'Artículo 0020' })).toBeDisabled();

    await fillRow(1, '7790001000017', 'A-01-01', 'B-02-01', '3');

    expect(within(grid).getByRole('textbox', { name: 'Artículo 0020' })).toBeEnabled();
    expect(within(grid).getByRole('textbox', { name: 'Artículo 0030' })).toBeDisabled();
    // Descripción y UM salen del artículo leído por su código de barras.
    expect(await within(grid).findByRole('gridcell', { name: 'Tornillo M8' })).toBeInTheDocument();
    expect(within(grid).getByRole('gridcell', { name: 'UN' })).toBeInTheDocument();
  });

  it('F8 exige un depósito que el usuario opera y F3 vuelve a la pantalla inicial, con aviso si hay posiciones', async () => {
    stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await type('Depósito', 'NORTE');
    await userEvent.keyboard('{F8}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Depósito: El valor no existe.');
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });

    await type('Depósito', 'CENTRAL');
    await startDocument();
    expect(screen.getByRole('textbox', { name: 'Depósito' })).toBeDisabled();

    // Sin posiciones, F3 vuelve sin preguntar.
    await userEvent.keyboard('{F3}');
    expect(await screen.findByRole('textbox', { name: 'Depósito' })).toBeEnabled();
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });

    await startDocument();
    await type('Artículo 0010', 'TOR-M8');
    await userEvent.keyboard('{F3}');

    const dialog = await screen.findByRole('dialog', { name: 'Salir sin grabar' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Salir sin grabar' }));
    await waitFor(() => {
      expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
    });

    // El documento descartado no vuelve al entrar de nuevo.
    await startDocument();
    expect(screen.getByRole('textbox', { name: 'Artículo 0010' })).toHaveValue('');
  });

  it('informa la posición de un artículo inexistente y no envía nada', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await fillRow(2, 'NO-EXISTE', 'A-01-01', 'B-02-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0020: El artículo NO-EXISTE no existe.');
    expect(screen.getAllByRole('row')[2]).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('rechaza en la pantalla el mismo origen y destino y un destino de sistema', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'A-01-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: Transfiere de la ubicación A-01-01 a sí misma.');

    await type('Ubicación de destino 0010', 'DESPACHO');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 0010: El destino es la ubicación de sistema DESPACHO');
    });
    expect(statusBar().getByRole('link', { name: /SYSTEM_LOCATION_NOT_ALLOWED/ })).toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('pide completar la posición y una cantidad entera', async () => {
    stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await type('Artículo 0010', 'TOR-M8');
    await userEvent.keyboard('{Control>}s{/Control}');

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Posición 0010: Ubicación de origen: complete este campo.');

    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '2,5');
    await userEvent.keyboard('{Control>}s{/Control}');

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 0010: Cantidad: ingrese un número entero mayor que cero.');
    });
  });

  it('cancelar el resumen no contabiliza y conserva lo cargado', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await userEvent.keyboard('{Control>}s{/Control}');

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar transferencia' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('No se contabilizó la transferencia.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad 0010' })).toHaveValue('3');
    expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(0);
  });

  it('marca la posición que el servidor rechaza y reenvía la corrección con la misma clave', async () => {
    const responses = [
      problemResponse(422, 'INSUFFICIENT_STOCK', {
        detail: 'El artículo TOR-M8 tiene 40 unidades disponibles en la ubicación A-01-01 y la operación pide 45.',
        context: { item: 10, requested: 45, quantity_available: 40 },
      }),
      posted(),
    ];
    const api = stubApi(routes(() => responses.shift() ?? posted()), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '45');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent(
      'Posición 0010: El artículo TOR-M8 tiene 40 unidades disponibles en la ubicación A-01-01 y la operación pide 45.',
    );
    expect(statusBar().getByRole('link', { name: /INSUFFICIENT_STOCK/ })).toBeInTheDocument();
    expect(screen.getAllByRole('row')[1]).toHaveAttribute('aria-invalid', 'true');

    await type('Cantidad 0010', '40');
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
          errors: { 'items.1': ['La posición 0020 mueve el mismo artículo en la misma ubicación que la posición 0010: cada existencia se mueve en una sola posición.'] },
        }),
      ),
      { parameters: { LGN: 'CENTRAL' }, favorites: [] },
    );

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '3');
    await fillRow(2, 'TOR-M8', 'A-01-01', 'B-02-01', '4');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('Error: La posición 0020 mueve el mismo artículo');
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
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();

    expect(await statusBar().findByRole('alert')).toHaveTextContent('No se recibió respuesta del servidor y no se sabe si el documento se contabilizó.');
    expect(screen.getByText(/Hay un envío sin respuesta/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Cantidad 0010' })).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: 'Artículo 0010' })).toBeDisabled();

    await postWithConfirmation();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
    await startDocument();
    expect(screen.getByRole('textbox', { name: 'Cantidad 0010' })).not.toHaveAttribute('readonly');
  });

  it('una nueva transferencia lleva otra clave', async () => {
    const api = stubApi(routes(posted), { parameters: { LGN: 'CENTRAL' }, favorites: [] });

    renderRoute('/t/LT10');
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();
    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000009 contabilizada.');
    });
    await startDocument();
    await fillRow(1, 'TOR-M8', 'A-01-01', 'B-02-01', '10');
    await postWithConfirmation();

    await waitFor(() => {
      expect(api.requestsTo('POST', '/api/v1/inventory/transfers')).toHaveLength(2);
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/transfers');

    expect(second?.headers.get('Idempotency-Key')).not.toBe(first?.headers.get('Idempotency-Key'));
  });
});
