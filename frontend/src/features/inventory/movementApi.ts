import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import {
  cursorListPath,
  cursorPageSchema,
  listPageSchema,
  listPath,
  type CursorListParams,
  type CursorPage,
} from '@/shared/api/listing';

// Libro de inventario (E3.12): líneas de GET /inventory/movements, por cursor y sin total, y
// operaciones de GET /inventory/operations y /inventory/operations/{id}.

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

// Línea del detalle de una operación (MB03): original, revertido y neto, en unidades.
export const operationLineSchema = movementLineSchema.extend({
  quantity_reversed: z.number().int(),
  quantity_net: z.number().int(),
});

export type OperationLine = z.infer<typeof operationLineSchema>;

const operationHeaderSchema = z.object({
  id: z.number().int(),
  number: z.string(),
  type: operationTypeSchema,
  warehouse_id: z.number().int(),
  reason_code: z.string().nullable(),
  reference_type: z.string().nullable(),
  reference_id: z.number().int().nullable(),
  reverses_operation_id: z.number().int().nullable(),
  notes: z.string().nullable(),
  performed_by: z.number().int(),
  performed_at: z.string(),
});

export const operationSchema = operationHeaderSchema.extend({
  warehouse_code: z.string().nullable(),
  reference_number: z.string().nullable().optional(),
  reverses_operation_number: z.string().nullable(),
  performed_by_username: z.string().nullable(),
  reversible_from_ledger: z.boolean(),
  movements: z.array(operationLineSchema),
  reversals: z.array(
    z.object({
      id: z.number().int(),
      number: z.string(),
      performed_by_username: z.string().nullable(),
      performed_at: z.string(),
    }),
  ),
});

export type Operation = z.infer<typeof operationSchema>;

// Prefijo de caché del libro: las transacciones que muevan stock (E3.17 en adelante) lo
// invalidan junto con el de las existencias.
export const ledgerQueryKey = ['inventory', 'ledger'] as const;

const movementPage = cursorPageSchema(movementSchema);

// Zona horaria del navegador: la API filtra cada fecha por el día completo en esa zona.
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function fetchMovements(params: CursorListParams, signal?: AbortSignal): Promise<CursorPage<Movement>> {
  const path = `${cursorListPath('/inventory/movements', params)}&${new URLSearchParams({ timezone: browserTimeZone() }).toString()}`;

  return api.request('GET', path, { schema: movementPage, signal });
}

const operationHeaderPage = listPageSchema(operationHeaderSchema);

// Busca una operación visible por su número; undefined si no existe o no se puede consultar
// (REG-005: un depósito fuera del alcance no se distingue de uno inexistente).
export async function findOperationId(number: string, signal?: AbortSignal): Promise<number | undefined> {
  const page = await api.request(
    'GET',
    listPath('/inventory/operations', {
      page: 1,
      perPage: 1,
      filters: { number: [{ sign: 'I', option: 'EQ', low: number }] },
    }),
    { schema: operationHeaderPage, signal },
  );

  return page.items[0]?.id;
}

const operationResponse = z.object({ data: operationSchema }).transform((response) => response.data);

export function fetchOperation(id: number, signal?: AbortSignal): Promise<Operation> {
  return api.request('GET', `/inventory/operations/${String(id)}`, { schema: operationResponse, signal });
}

// Número de operación como lo escribe el usuario: solo dígitos, sin los ceros a la izquierda
// que agrega el formato de 10 posiciones.
export function normalizeOperationNumber(text: string): string {
  const digits = text.trim();

  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, '') : digits;
}

// Enlaces entre transacciones del libro: MB51 abre MB03 en la operación de una línea, y MMBE
// abre MB51 en el artículo y la ubicación de una existencia.
export const ledgerLinkParams = { operation: 'operation', warehouse: 'warehouse', sku: 'sku', location: 'location' } as const;

// MB03 abre MBST con la operación cargada.
export function reversalLink(number: string): string {
  return `/t/MBST?${new URLSearchParams({ [ledgerLinkParams.operation]: number }).toString()}`;
}

export function operationLink(number: string): string {
  return `/t/MB03?${new URLSearchParams({ [ledgerLinkParams.operation]: number }).toString()}`;
}

export function movementsLink(criteria: { warehouse: string; sku: string; location: string }): string {
  return `/t/MB51?${new URLSearchParams({
    [ledgerLinkParams.warehouse]: criteria.warehouse,
    [ledgerLinkParams.sku]: criteria.sku,
    [ledgerLinkParams.location]: criteria.location,
  }).toString()}`;
}
