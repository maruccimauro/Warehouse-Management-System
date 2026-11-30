import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse, problemResponse, stubApi, testUser, userResponse, type RecordedRequest } from '@/test/fakeApi';
import { renderRoute } from '@/test/renderRoute';
import { central, page, products, selectionLow, statusBar, type } from '@/test/stockDocumentFixtures';

// Pruebas de componente de E3.20 sobre el armazón completo: revertir operación (MBST).

const supervisor = testUser({ warehouses: [central], permissions: ['inventory.reverse'] });

function line(overrides: Record<string, unknown>) {
  return {
    id: 20,
    operation_id: 9,
    item_number: 10,
    warehouse_id: 1,
    product_id: 3,
    sku: 'TOR-M8',
    product_name: 'Tornillo M8',
    location_id: 6,
    location_code: 'A-01-01',
    movement_code: 931,
    movement_name: 'Transferencia, salida',
    direction: 'out',
    delta: -6,
    balance_after: 4,
    reverses_movement_id: null,
    created_at: '2026-11-29T12:00:00.000000Z',
    quantity_reversed: 2,
    quantity_net: 4,
    ...overrides,
  };
}

const header = {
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

// Transferencia de dos posiciones: la 0010 con 2 de 6 ya revertidas y la 0020 sin revertir.
const transfer = {
  ...header,
  warehouse_code: 'CENTRAL',
  reverses_operation_number: null,
  performed_by_username: 'JPEREZ',
  reversible_from_ledger: true,
  movements: [
    line({}),
    line({ id: 21, location_code: 'B-02-01', location_id: 7, direction: 'in', delta: 6, movement_name: 'Transferencia, entrada' }),
    line({ id: 22, item_number: 20, product_id: 4, sku: 'ARA-M8', product_name: 'Arandela M8', delta: -5, quantity_reversed: 0, quantity_net: 5 }),
    line({ id: 23, item_number: 20, product_id: 4, sku: 'ARA-M8', product_name: 'Arandela M8', location_code: 'B-02-01', location_id: 7, direction: 'in', delta: 5, quantity_reversed: 0, quantity_net: 5 }),
  ],
  reversals: [],
};

function routes(operation: Record<string, unknown>, post: (request: RecordedRequest) => Response | Promise<Response>) {
  return {
    'GET /api/v1/auth/me': () => userResponse(supervisor),
    'GET /api/v1/warehouses': () => page([{ ...central, address: null, is_active: true }]),
    'GET /api/v1/units': () => page([{ id: 1, code: 'UN', name: 'Unidad' }]),
    'GET /api/v1/products': (request: RecordedRequest) => page(products.filter((product) => product.sku === selectionLow(request, 'sku'))),
    'GET /api/v1/inventory/operations': () => page([header]),
    'GET /api/v1/inventory/operations/9': () => jsonResponse(200, { data: operation }),
    'POST /api/v1/inventory/operations/9/reverse': post,
  };
}

const posted = () => jsonResponse(201, { data: { id: 12, number: '4900000012' } });

async function openOperation() {
  await type('Operación', '4900000009');
  await userEvent.keyboard('{F8}');
}

async function grabar() {
  await userEvent.keyboard('{Control>}s{/Control}');
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('MBST: revertir operación', () => {
  it('muestra una fila por posición con original, revertido y saldo, y revierte solo las posiciones con cantidad', async () => {
    const api = stubApi(routes(transfer, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();

    const grid = await screen.findByRole('grid', { name: 'Posiciones' });

    // La transferencia se ve por posición: origen y destino en la misma fila.
    expect(within(grid).getAllByRole('textbox', { name: /^Cantidad a revertir/ })).toHaveLength(2);
    expect(within(grid).getAllByRole('gridcell', { name: 'B-02-01' })).toHaveLength(2);

    await type('Motivo', 'Ubicación equivocada');
    await type('Cantidad a revertir 0010', '3');
    await grabar();

    const dialog = await screen.findByRole('dialog', { name: 'Contabilizar reversión' });

    expect(dialog).toHaveTextContent('Se contabiliza la reversión de 1 posición de la operación 4900000009.');
    expect(within(dialog).getAllByRole('row')[1]).toHaveTextContent(/0010\s*TOR-M8 Tornillo M8\s*A-01-01\s*B-02-01\s*3 UN\s*1 UN/);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000012 contabilizada.');
    });

    const [request] = api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse');

    expect(request?.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(request?.body).toEqual({ notes: 'Ubicación equivocada', items: [{ item_number: 10, quantity: 3 }] });
    // Vuelve a la pantalla inicial con el número.
    expect(await screen.findByRole('textbox', { name: 'Operación' })).toHaveValue('4900000009');
  });

  it('completa cada posición con su saldo con Revertir saldo completo', async () => {
    const api = stubApi(routes(transfer, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();
    await type('Motivo', 'Error de carga');
    await userEvent.click(await screen.findByRole('button', { name: 'Revertir saldo completo' }));

    expect(screen.getByRole('textbox', { name: 'Cantidad a revertir 0010' })).toHaveValue('4');
    expect(screen.getByRole('textbox', { name: 'Cantidad a revertir 0020' })).toHaveValue('5');

    await grabar();
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Contabilizar reversión' })).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse')).toHaveLength(1);
    });
    expect(api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse')[0]?.body).toEqual({
      notes: 'Error de carga',
      items: [
        { item_number: 10, quantity: 4 },
        { item_number: 20, quantity: 5 },
      ],
    });
  });

  it('avisa y no envía nada si no se ingresó ninguna cantidad', async () => {
    const api = stubApi(routes(transfer, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();
    await type('Motivo', 'Error de carga');
    await grabar();

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('No se ingresó ninguna cantidad para revertir');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse')).toHaveLength(0);
  });

  it('rechaza en la pantalla una cantidad mayor que el saldo y marca la posición', async () => {
    const api = stubApi(routes(transfer, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();
    await type('Motivo', 'Error de carga');
    await type('Cantidad a revertir 0010', '5');
    await grabar();

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('Posición 0010: Revierte 5 y el saldo de la posición es 4.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad a revertir 0010' })).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse')).toHaveLength(0);
  });

  it('exige el motivo', async () => {
    const api = stubApi(routes(transfer, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();
    await type('Cantidad a revertir 0020', '1');
    await grabar();

    expect(await screen.findByRole('textbox', { name: 'Motivo' })).toHaveAttribute('aria-invalid', 'true');
    expect(api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse')).toHaveLength(0);
  });

  it('marca la posición que el servidor rechaza porque otro usuario la revirtió antes, sin revertir ninguna', async () => {
    let attempt = 0;
    const api = stubApi(
      routes(transfer, () => {
        attempt += 1;

        return attempt === 1
          ? problemResponse(422, 'REVERSAL_EXCEEDS_REMAINING', { detail: 'La posición 0020 revierte 5 y le quedan 2 por revertir.', context: { item: 20, quantity_remaining: 2 } })
          : posted();
      }),
      { favorites: [] },
    );

    renderRoute('/t/MBST');
    await openOperation();
    await type('Motivo', 'Error de carga');
    await type('Cantidad a revertir 0010', '1');
    await type('Cantidad a revertir 0020', '5');
    await grabar();
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Contabilizar reversión' })).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('La posición 0020 revierte 5 y le quedan 2 por revertir.');
    });
    expect(screen.getByRole('textbox', { name: 'Cantidad a revertir 0020' })).toHaveAttribute('aria-invalid', 'true');
    // Lo cargado queda: se corrige y se reenvía con la misma clave.
    expect(screen.getByRole('textbox', { name: 'Cantidad a revertir 0010' })).toHaveValue('1');

    await type('Cantidad a revertir 0020', '2');
    await grabar();
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Contabilizar reversión' })).getByRole('button', { name: 'Contabilizar' }));

    await waitFor(() => {
      expect(statusBar().getByRole('status')).toHaveTextContent('Operación 4900000012 contabilizada.');
    });

    const [first, second] = api.requestsTo('POST', '/api/v1/inventory/operations/9/reverse');

    expect(second?.headers.get('Idempotency-Key')).toBe(first?.headers.get('Idempotency-Key'));
  });

  it('no entra a la pantalla de trabajo con una operación que no se revierte desde el libro', async () => {
    stubApi(routes({ ...transfer, type: 'reversal', reversible_from_ledger: false }, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('La operación 4900000009 no se revierte desde esta transacción');
    });
    expect(screen.queryByRole('grid', { name: 'Posiciones' })).not.toBeInTheDocument();
  });

  it('no entra a la pantalla de trabajo con una operación ya revertida por completo', async () => {
    const reversed = { ...transfer, movements: transfer.movements.map((movement) => ({ ...movement, quantity_reversed: Math.abs(movement.delta), quantity_net: 0 })) };

    stubApi(routes(reversed, posted), { favorites: [] });

    renderRoute('/t/MBST');
    await openOperation();

    await waitFor(() => {
      expect(statusBar().getByRole('alert')).toHaveTextContent('La operación 4900000009 ya está revertida por completo');
    });
  });

  it('no abre sin el permiso de revertir', async () => {
    stubApi({ ...routes(transfer, posted), 'GET /api/v1/auth/me': () => userResponse(testUser({ warehouses: [central] })) });

    renderRoute('/t/MBST');

    const bar = within(await screen.findByRole('contentinfo', { name: 'Barra de estado' }));

    expect(await bar.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Operación' })).not.toBeInTheDocument();
  });
});
