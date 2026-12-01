import type { FieldDefinition } from '@/shared/fields/fieldDefinition';
import { isAuditAction, isAuditEntity } from './auditApi';
import { AuditActionField, AuditEntityField } from './AuditFields';

// Datos de la auditoría en el diccionario de campos (regla de diseño de pantallas, punto 2).
// La fecha del registro se busca por día y se muestra con la hora. La acción y la entidad
// llevan su F4 y se muestran con su texto; una que la interfaz no conoce, con su código.
export const occurredAtField: FieldDefinition = {
  id: 'occurredAt',
  type: 'datetime',
};

export const auditActionField: FieldDefinition = {
  id: 'auditAction',
  control: AuditActionField,
  format: (value, t) => {
    const action = typeof value === 'string' ? value : '';

    return isAuditAction(action) ? t(`actions.${action}`, { ns: 'audit' }) : action;
  },
};

export const auditEntityField: FieldDefinition = {
  id: 'auditEntity',
  control: AuditEntityField,
  format: (value, t) => {
    const entity = typeof value === 'string' ? value : '';

    return isAuditEntity(entity) ? t(`entities.${entity}`, { ns: 'audit' }) : entity;
  },
};

// Clave legible de la entidad: el código de la ubicación, el SKU, el número de la operación.
export const auditObjectField: FieldDefinition = { id: 'auditObject' };

// Detalle de un registro: cada atributo con su valor antes y después, y si cambió.
export const auditAttributeField: FieldDefinition = { id: 'auditAttribute' };
export const valueBeforeField: FieldDefinition = { id: 'valueBefore' };
export const valueAfterField: FieldDefinition = { id: 'valueAfter' };
export const valueChangedField: FieldDefinition = { id: 'valueChanged' };
