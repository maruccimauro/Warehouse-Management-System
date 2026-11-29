import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import { listPageSchema, listPath, type ListPage, type ListParams } from '@/shared/api/listing';

// Existencias de GET /inventory/stocks (E3.12): una fila por artículo y ubicación, con las
// cantidades física, reservada, bloqueada y disponible en la unidad base del artículo.
export const stockSchema = z.object({
  id: z.number().int(),
  warehouse_id: z.number().int(),
  warehouse_code: z.string().nullable(),
  product_id: z.number().int(),
  sku: z.string().nullable(),
  product_name: z.string().nullable(),
  base_uom_code: z.string().nullable(),
  location_id: z.number().int(),
  location_code: z.string().nullable(),
  zone_id: z.number().int().nullable(),
  zone_code: z.string().nullable(),
  quantity_on_hand: z.number().int(),
  quantity_reserved: z.number().int(),
  quantity_blocked: z.number().int(),
  quantity_available: z.number().int(),
  last_movement_at: z.string().nullable(),
});

export type Stock = z.infer<typeof stockSchema>;

const stockPage = listPageSchema(stockSchema);

// Prefijo de caché de las existencias: las transacciones que muevan stock (E3.17 en
// adelante) lo invalidan para que la lista no muestre cantidades viejas.
export const stocksQueryKey = ['inventory', 'stocks'] as const;

export function fetchStocks(params: ListParams, signal?: AbortSignal): Promise<ListPage<Stock>> {
  return api.request('GET', listPath('/inventory/stocks', params), { schema: stockPage, signal });
}
