import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import { listPageSchema, listPath } from '@/shared/api/listing';

// Bloqueos de stock (E3.08, E3.20): cuarentena de una cantidad de una existencia, sin moverla.
// Bloquear y desbloquear reciben varias posiciones y son todo o nada; cada uno viaja con la
// clave de idempotencia de su documento (ADR-007).

export const blockReasons = ['quarantine', 'damage_review', 'quality_hold', 'other'] as const;

export type BlockReason = (typeof blockReasons)[number];

export function isBlockReason(value: string): value is BlockReason {
  return (blockReasons as readonly string[]).includes(value);
}

export const stockBlockSchema = z.object({
  id: z.number().int(),
  stock_id: z.number().int(),
  warehouse_id: z.number().int().nullable(),
  product_id: z.number().int().nullable(),
  sku: z.string().nullable(),
  location_id: z.number().int().nullable(),
  location_code: z.string().nullable(),
  quantity: z.number().int(),
  quantity_released: z.number().int(),
  quantity_remaining: z.number().int(),
  reason_code: z.string(),
  notes: z.string().nullable(),
  status: z.string(),
  created_at: z.string(),
});

export type StockBlock = z.infer<typeof stockBlockSchema>;

const blocksResponse = z.object({ data: z.array(stockBlockSchema) }).transform((response) => response.data);
const blockPage = listPageSchema(stockBlockSchema);

export interface BlockItemInput {
  product_id: number;
  location_id: number;
  quantity: number;
  reason_code: BlockReason;
  notes?: string;
}

export interface BlockInput {
  warehouse_id: number;
  items: BlockItemInput[];
}

export function blockStock(input: BlockInput, idempotencyKey: string): Promise<StockBlock[]> {
  return api.request('POST', '/inventory/blocks', { body: input, idempotencyKey, schema: blocksResponse });
}

export interface ReleaseInput {
  warehouse_id: number;
  items: { block_id: number; quantity: number }[];
}

export function releaseBlocks(input: ReleaseInput, idempotencyKey: string): Promise<StockBlock[]> {
  return api.request('POST', '/inventory/blocks/release', { body: input, idempotencyKey, schema: blocksResponse });
}

export const blocksQueryKey = ['inventory', 'blocks'] as const;

// Bloqueos activos de un depósito, todos (el desbloqueo los muestra en una grilla local), del
// más antiguo al más reciente.
export async function fetchActiveBlocks(warehouseId: number, signal?: AbortSignal): Promise<StockBlock[]> {
  const blocks: StockBlock[] = [];

  for (let page = 1, lastPage = 1; page <= lastPage; page += 1) {
    const result = await api.request(
      'GET',
      listPath('/inventory/blocks', { page, perPage: 200, sort: { field: 'id', desc: false }, filters: { warehouse_id: [String(warehouseId)] } }),
      { schema: blockPage, signal },
    );

    lastPage = result.lastPage;
    blocks.push(...result.items);
  }

  return blocks;
}
