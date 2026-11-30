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
