import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import { cursorListPath, cursorPageSchema, type CursorListParams, type CursorPage } from '@/shared/api/listing';

// Libro de inventario (E3.12): líneas de GET /inventory/movements, por cursor y sin total.

export const operationTypes = [
  'receipt',
  'putaway',
  'transfer',
  'adjustment_in',
  'adjustment_out',
  'pick',
  'dispatch',
  'stocktake_adjustment',
  'reversal',
] as const;

export type OperationType = (typeof operationTypes)[number];

// Un tipo que el cliente todavía no conoce se muestra con su valor en lugar de rechazar la
// respuesta entera.
const operationTypeSchema = z.string();

const movementLineSchema = z.object({
  id: z.number().int(),
  operation_id: z.number().int(),
  item_number: z.number().int(),
  warehouse_id: z.number().int(),
  product_id: z.number().int(),
  sku: z.string().nullable(),
  product_name: z.string().nullable().optional(),
  location_id: z.number().int(),
  location_code: z.string().nullable(),
  movement_code: z.number().int(),
  movement_name: z.string().nullable().optional(),
  direction: z.enum(['in', 'out']),
  delta: z.number().int(),
  balance_after: z.number().int(),
  reverses_movement_id: z.number().int().nullable(),
  created_at: z.string(),
});

// Línea de la lista de movimientos (MB51): suma la operación, el depósito, la unidad base y el
// usuario, que la consulta trae unidos.
export const movementSchema = movementLineSchema.extend({
  operation_number: z.string(),
  operation_type: operationTypeSchema,
  performed_by: z.number().int(),
  performed_by_username: z.string().nullable(),
  warehouse_code: z.string().nullable(),
  base_uom_code: z.string().nullable(),
});

export type Movement = z.infer<typeof movementSchema>;

// Prefijo de caché del libro: las transacciones que muevan stock (E3.17 en adelante) lo
// invalidan junto con el de las existencias.
export const ledgerQueryKey = ['inventory', 'ledger'] as const;

const movementPage = cursorPageSchema(movementSchema);

// Zona horaria del navegador: la API filtra cada fecha por el día completo en esa zona.
function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function fetchMovements(params: CursorListParams, signal?: AbortSignal): Promise<CursorPage<Movement>> {
  const path = `${cursorListPath('/inventory/movements', params)}&${new URLSearchParams({ timezone: browserTimeZone() }).toString()}`;

  return api.request('GET', path, { schema: movementPage, signal });
}
