import { z } from 'zod';
import { browserTimeZone } from '@/features/inventory/movementApi';
import { api } from '@/shared/api/apiClient';
import { cursorListPath, cursorPageSchema, type CursorListParams, type CursorPage } from '@/shared/api/listing';

// Lista de auditoría (E3.22): registros de GET /audit-logs, por cursor y sin total.

// Acciones y entidades que el sistema registra hoy, en el orden del F4. Una que el cliente
// todavía no conoce se muestra con su código en lugar de rechazar la respuesta.
export const auditActions = [
  'inventory_operation.created',
  'stock_adjustment.created',
  'stock_adjustment.items_approved',
  'stock_adjustment.items_rejected',
  'stock_block.created',
  'stock_block.released',
  'location.blocked',
  'location.unblocked',
  'warehouse.activated',
  'warehouse.deactivated',
  'product.status_changed',
  'product.adjustment_thresholds_changed',
  'supplier.activated',
  'supplier.deactivated',
  'user.created',
  'user.activated',
  'user.deactivated',
  'user.roles_changed',
  'user.warehouses_changed',
  'user.password_reset',
  'user.password_changed',
] as const;

export type AuditAction = (typeof auditActions)[number];

export const auditEntities = ['inventory_operation', 'stock_adjustment', 'stock_block', 'location', 'warehouse', 'product', 'supplier', 'user'] as const;

export type AuditEntity = (typeof auditEntities)[number];

export function isAuditAction(value: string): value is AuditAction {
  return (auditActions as readonly string[]).includes(value);
}

export function isAuditEntity(value: string): value is AuditEntity {
  return (auditEntities as readonly string[]).includes(value);
}

// Valores antes y después tal como se grabaron: planos, con listas de valores simples.
const auditValuesSchema = z.record(z.string(), z.unknown()).nullable();

export const auditLogSchema = z.object({
  id: z.number().int(),
  occurred_at: z.string(),
  user_id: z.number().int().nullable(),
  username: z.string().nullable(),
  warehouse_id: z.number().int().nullable(),
  warehouse_code: z.string().nullable(),
  action: z.string(),
  auditable_type: z.string(),
  auditable_id: z.number().int(),
  auditable_key: z.string(),
  before: auditValuesSchema,
  after: auditValuesSchema,
  operation_id: z.number().int().nullable(),
  operation_number: z.string().nullable(),
  ip: z.string().nullable(),
  request_id: z.string().nullable(),
});

export type AuditLog = z.infer<typeof auditLogSchema>;

export const auditQueryKey = ['audit', 'logs'] as const;

const auditPage = cursorPageSchema(auditLogSchema);

export function fetchAuditLogs(params: CursorListParams, signal?: AbortSignal): Promise<CursorPage<AuditLog>> {
  const path = `${cursorListPath('/audit-logs', params)}&${new URLSearchParams({ timezone: browserTimeZone() }).toString()}`;

  return api.request('GET', path, { schema: auditPage, signal });
}

// Campo del detalle: un atributo de los valores antes o después, con los dos valores. Un
// atributo que solo está en uno de los lados se muestra vacío en el otro.
export interface AuditValueRow {
  attribute: string;
  before: unknown;
  after: unknown;
  changed: boolean;
}

export function auditValueRows(log: Pick<AuditLog, 'before' | 'after'>): AuditValueRow[] {
  const before = log.before ?? {};
  const after = log.after ?? {};
  const attributes = [...new Set([...Object.keys(before), ...Object.keys(after)])];

  return attributes.map((attribute) => ({
    attribute,
    before: before[attribute],
    after: after[attribute],
    changed: JSON.stringify(before[attribute] ?? null) !== JSON.stringify(after[attribute] ?? null),
  }));
}
