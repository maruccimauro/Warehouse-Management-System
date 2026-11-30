import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import { fetchStocks, type Stock } from './stockApi';

// Operaciones que escriben stock (E3.17 en adelante). Cada una viaja con la clave de
// idempotencia del documento (ADR-007) y responde la operación contabilizada con su número.

// Límite de posiciones por documento: el mismo que el backend (TransferStock::MAX_ITEMS).
export const maxDocumentItems = 100;
export const notesMaxLength = 500;

const postedOperationResponse = z
  .object({ data: z.object({ id: z.number().int(), number: z.string() }) })
  .transform((response) => response.data);

export type PostedOperation = z.infer<typeof postedOperationResponse>;

export interface TransferItemInput {
  product_id: number;
  from_location_id: number;
  to_location_id: number;
  quantity: number;
}

export interface TransferInput {
  warehouse_id: number;
  notes?: string;
  items: TransferItemInput[];
}

export function transferStock(input: TransferInput, idempotencyKey: string): Promise<PostedOperation> {
  return api.request('POST', '/inventory/transfers', { body: input, idempotencyKey, schema: postedOperationResponse });
}

export type AdjustmentDirection = 'in' | 'out';

// Motivos que admite cada dirección (INV-008, AdjustStock::reasonsFor). La carga inicial tiene
// su propia transacción (MB1C).
export const adjustmentReasons: Readonly<Record<AdjustmentDirection, readonly string[]>> = {
  in: ['found', 'correction'],
  out: ['damage', 'loss', 'correction'],
};

export interface LocatedItemInput {
  product_id: number;
  location_id: number;
  quantity: number;
}

export interface AdjustmentInput {
  warehouse_id: number;
  direction: AdjustmentDirection;
  reason_code: string;
  notes?: string;
  items: LocatedItemInput[];
}

// Documento de ajuste: cada posición se contabiliza en el momento o queda pendiente de
// aprobación si supera el umbral de su artículo. El servidor responde 201 o 202 según haya
// pendientes; la pantalla lo deduce de las posiciones, que son el contrato.
const adjustmentResponse = z
  .object({
    data: z.object({
      id: z.number().int(),
      number: z.string(),
      status: z.string(),
      items: z.array(z.object({ item_number: z.number().int(), status: z.string(), operation_number: z.string().nullable() })),
    }),
  })
  .transform((response) => response.data);

export type PostedAdjustment = z.infer<typeof adjustmentResponse>;

export function adjustStock(input: AdjustmentInput, idempotencyKey: string): Promise<PostedAdjustment> {
  return api.request('POST', '/inventory/adjustments', { body: input, idempotencyKey, schema: adjustmentResponse });
}

export interface InitialLoadInput {
  warehouse_id: number;
  notes?: string;
  items: LocatedItemInput[];
}

export function loadInitialStock(input: InitialLoadInput, idempotencyKey: string): Promise<PostedOperation> {
  return api.request('POST', '/inventory/initial-loads', { body: input, idempotencyKey, schema: postedOperationResponse });
}

// Filtro de lista que admite el backend por campo (ListRequest::MAX_FILTER_VALUES).
const maxFilterValues = 50;

function chunks<T>(values: readonly T[]): T[][] {
  const result: T[][] = [];

  for (let start = 0; start < values.length; start += maxFilterValues) {
    result.push(values.slice(start, start + maxFilterValues));
  }

  return result;
}

// Existencias de los pares artículo y ubicación de un documento, para mostrar el disponible
// antes de contabilizar. Es informativo: el servidor vuelve a controlarlo al contabilizar.
export async function fetchStocksOf(
  warehouseId: number,
  pairs: readonly { productId: number; locationId: number }[],
  signal?: AbortSignal,
): Promise<Map<string, Stock>> {
  const found = new Map<string, Stock>();
  const productIds = [...new Set(pairs.map((pair) => String(pair.productId)))];
  const locationIds = [...new Set(pairs.map((pair) => String(pair.locationId)))];

  for (const products of chunks(productIds)) {
    for (const locations of chunks(locationIds)) {
      for (let page = 1, lastPage = 1; page <= lastPage; page += 1) {
        const result = await fetchStocks(
          { page, perPage: 200, filters: { warehouse_id: [String(warehouseId)], product_id: products, location_id: locations } },
          signal,
        );

        lastPage = result.lastPage;
        result.items.forEach((stock) => found.set(stockPairKey(stock.product_id, stock.location_id), stock));
      }
    }
  }

  return found;
}

export function stockPairKey(productId: number, locationId: number): string {
  return `${String(productId)}:${String(locationId)}`;
}

export interface ReversalInput {
  notes: string;
  items: { item_number: number; quantity: number }[];
}

// Reversión de una operación (E3.09): las posiciones y cantidades a revertir y el motivo. Responde
// la operación de reversión con su número.
export function reverseOperation(operationId: number, input: ReversalInput, idempotencyKey: string): Promise<PostedOperation> {
  return api.request('POST', `/inventory/operations/${String(operationId)}/reverse`, { body: input, idempotencyKey, schema: postedOperationResponse });
}
