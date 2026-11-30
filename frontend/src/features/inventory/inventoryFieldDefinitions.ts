import type { FieldDefinition } from '@/shared/fields/fieldDefinition';

// Datos del stock en el diccionario de campos (regla de diseño de pantallas, punto 2). Las
// cantidades de stock se suman.
export const onHandField: FieldDefinition = { id: 'onHand', type: 'number', summable: true };
export const reservedField: FieldDefinition = { id: 'reserved', type: 'number', summable: true };
export const blockedField: FieldDefinition = { id: 'blocked', type: 'number', summable: true };
export const availableField: FieldDefinition = { id: 'available', type: 'number', summable: true };
export const lastMovementField: FieldDefinition = { id: 'lastMovement', type: 'datetime' };
