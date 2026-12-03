import { z } from 'zod';
import { api } from '@/shared/api/apiClient';
import { listPageSchema, listPath, type ListPage, type ListParams } from '@/shared/api/listing';

// Documentos de ajuste y sus solicitudes (E3.23, E3.24): GET /inventory/adjustments/{id} para
// visualizar el documento (MB123), GET /inventory/adjustment-items para la lista de solicitudes
// (MB121), una fila por posición, y POST /inventory/adjustments/{id}/approve y /reject para
// decidir posiciones de un mismo documento, todo o nada (D13 de E3).

// Estados de una posición. posted se contabilizó al crear el documento; pending espera la
// decisión de otro usuario; approved se contabilizó al aprobarla; rejected no movió stock.
export const adjustmentItemStatuses = ['posted', 'pending', 'approved', 'rejected'] as const;

export type AdjustmentItemStatus = (typeof adjustmentItemStatuses)[number];

// Estados que lista la lista de solicitudes: una posición posted no fue una solicitud (D3).
export const adjustmentRequestStatuses = ['pending', 'approved', 'rejected'] as const;

const adjustmentItemSchema = z.object({
  item_number: z.number().int(),
  product_id: z.number().int(),
  sku: z.string().nullable(),
  product_name: z.string().nullable(),
  base_uom_code: z.string().nullable(),
  location_id: z.number().int(),
  location_code: z.string().nullable(),
  quantity: z.number().int(),
  approval_threshold: z.number().int().nullable(),
  status: z.string(),
  operation_id: z.number().int().nullable(),
  operation_number: z.string().nullable(),
  decided_by: z.number().int().nullable(),
  decided_by_username: z.string().nullable(),
  decided_at: z.string().nullable(),
  decision_notes: z.string().nullable(),
});

export type AdjustmentItem = z.infer<typeof adjustmentItemSchema>;

const adjustmentSchema = z.object({
  id: z.number().int(),
  number: z.string(),
  warehouse_id: z.number().int(),
  warehouse_code: z.string().nullable(),
  direction: z.enum(['in', 'out']),
  reason_code: z.string(),
  status: z.string(),
  notes: z.string().nullable(),
  created_by: z.number().int(),
  created_by_username: z.string().nullable(),
  created_at: z.string(),
  items: z.array(adjustmentItemSchema),
});

export type Adjustment = z.infer<typeof adjustmentSchema>;

// Fila de la lista de solicitudes: la posición con los datos de su documento.
const adjustmentRequestSchema = z.object({
  adjustment_id: z.number().int(),
  adjustment_number: z.string(),
  direction: z.enum(['in', 'out']),
  reason_code: z.string(),
  notes: z.string().nullable(),
  created_by: z.number().int(),
  created_by_username: z.string().nullable(),
  created_at: z.string(),
  warehouse_id: z.number().int(),
  warehouse_code: z.string().nullable(),
  item_number: z.number().int(),
  product_id: z.number().int(),
  sku: z.string().nullable(),
  product_name: z.string().nullable(),
  base_uom_code: z.string().nullable(),
  location_id: z.number().int(),
  location_code: z.string().nullable(),
  quantity: z.number().int(),
  quantity_available: z.number().int(),
  approval_threshold: z.number().int().nullable(),
  status: z.string(),
  operation_id: z.number().int().nullable(),
  operation_number: z.string().nullable(),
  decided_by: z.number().int().nullable(),
  decided_by_username: z.string().nullable(),
  decided_at: z.string().nullable(),
  decision_notes: z.string().nullable(),
});

export type AdjustmentRequest = z.infer<typeof adjustmentRequestSchema>;

// Prefijo de caché de los documentos de ajuste y sus solicitudes: decidir una posición lo
// invalida, junto con las existencias y el libro.
export const adjustmentsQueryKey = ['inventory', 'adjustments'] as const;

const adjustmentHeaderPage = listPageSchema(z.object({ id: z.number().int() }));

// Busca un documento visible por su número; undefined si no existe o no se puede consultar
// (REG-005). filter[status] vacío: el documento se busca con cualquier estado de posición.
export async function findAdjustmentId(number: string, signal?: AbortSignal): Promise<number | undefined> {
  const page = await api.request(
    'GET',
    listPath('/inventory/adjustments', {
      page: 1,
      perPage: 1,
      filters: { status: '', number: [{ sign: 'I', option: 'EQ', low: number }] },
    }),
    { schema: adjustmentHeaderPage, signal },
  );

  return page.items[0]?.id;
}

const adjustmentResponse = z.object({ data: adjustmentSchema }).transform((response) => response.data);

export function fetchAdjustment(id: number, signal?: AbortSignal): Promise<Adjustment> {
  return api.request('GET', `/inventory/adjustments/${String(id)}`, { schema: adjustmentResponse, signal });
}

const adjustmentRequestPage = listPageSchema(adjustmentRequestSchema);

export function fetchAdjustmentRequests(params: ListParams, signal?: AbortSignal): Promise<ListPage<AdjustmentRequest>> {
  return api.request('GET', listPath('/inventory/adjustment-items', params), { schema: adjustmentRequestPage, signal });
}

export interface AdjustmentDecision {
  items: number[];
  notes?: string;
}

// Aprueba posiciones de un documento: las contabiliza juntas en una operación nueva.
export function approveAdjustmentItems(adjustmentId: number, decision: AdjustmentDecision, idempotencyKey: string): Promise<Adjustment> {
  return api.request('POST', `/inventory/adjustments/${String(adjustmentId)}/approve`, { body: decision, idempotencyKey, schema: adjustmentResponse });
}

// Rechaza posiciones de un documento con un motivo, que se copia en cada posición.
export function rejectAdjustmentItems(adjustmentId: number, decision: Required<AdjustmentDecision>, idempotencyKey: string): Promise<Adjustment> {
  return api.request('POST', `/inventory/adjustments/${String(adjustmentId)}/reject`, { body: decision, idempotencyKey, schema: adjustmentResponse });
}

// Número de documento como lo escribe el usuario: solo dígitos, sin los ceros a la izquierda.
export function normalizeAdjustmentNumber(text: string): string {
  const digits = text.trim();

  return /^\d+$/.test(digits) ? digits.replace(/^0+(?=\d)/, '') : digits;
}

// Enlaces: MB03 y la lista de solicitudes abren el documento en MB123; el aviso de la bandeja
// abre la lista de solicitudes (MB121) filtrada por el documento.
export const adjustmentLinkParams = { adjustment: 'adjustment' } as const;

export function adjustmentLink(number: string): string {
  return `/t/MB123?${new URLSearchParams({ [adjustmentLinkParams.adjustment]: number }).toString()}`;
}

export function adjustmentRequestsLink(number: string): string {
  return `/t/MB121?${new URLSearchParams({ [adjustmentLinkParams.adjustment]: number }).toString()}`;
}
