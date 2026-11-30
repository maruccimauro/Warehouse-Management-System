import type { FieldDefinition } from '@/shared/fields/fieldDefinition';
import { formatItemNumber } from './itemNumbers';

// Datos del stock en el diccionario de campos (regla de diseño de pantallas, punto 2). Las
// cantidades de stock se suman.
export const onHandField: FieldDefinition = { id: 'onHand', type: 'number', summable: true };
export const reservedField: FieldDefinition = { id: 'reserved', type: 'number', summable: true };
export const blockedField: FieldDefinition = { id: 'blocked', type: 'number', summable: true };
export const availableField: FieldDefinition = { id: 'available', type: 'number', summable: true };
export const lastMovementField: FieldDefinition = { id: 'lastMovement', type: 'datetime' };

// Libro de movimientos. La cantidad de un movimiento se suma; el saldo posterior no, porque es
// una foto de un momento. La fecha de contabilización se busca por día y se muestra con la hora.
export const postedAtField: FieldDefinition = { id: 'postedAt', type: 'datetime' };
export const operationField: FieldDefinition = { id: 'operation' };
// Posición del documento, de diez en diez: se muestra con cuatro dígitos (0010).
export const itemField: FieldDefinition = { id: 'item', format: (value) => (typeof value === 'number' ? formatItemNumber(value) : '') };
export const movementCodeField: FieldDefinition = { id: 'movementCode' };
export const movementNameField: FieldDefinition = { id: 'movementName' };
export const quantityField: FieldDefinition = { id: 'quantity', type: 'number', summable: true };
export const balanceAfterField: FieldDefinition = { id: 'balanceAfter', type: 'number' };

// Reversión (MBST): original, revertido y saldo revertible de una posición, que se suman, y la
// cantidad a revertir, que no (cada posición está en su unidad).
export const originalField: FieldDefinition = { id: 'original', type: 'number', summable: true };
export const reversedField: FieldDefinition = { id: 'reversed', type: 'number', summable: true };
export const netField: FieldDefinition = { id: 'net', type: 'number', summable: true };
export const reverseQuantityField: FieldDefinition = { id: 'reverseQuantity', type: 'number' };

// Bloqueo de stock (MB130): el número del bloqueo, su motivo (con su texto), sus notas, lo
// bloqueado (blockedField), lo ya desbloqueado y lo pendiente, que se suman, y la cantidad a
// desbloquear, que no. La fecha se busca y se muestra con la hora.
export const blockField: FieldDefinition = { id: 'block' };
export const blockReasonField: FieldDefinition = { id: 'blockReason' };
export const blockNotesField: FieldDefinition = { id: 'blockNotes' };
export const releasedField: FieldDefinition = { id: 'released', type: 'number', summable: true };
export const pendingField: FieldDefinition = { id: 'pending', type: 'number', summable: true };
export const releaseQuantityField: FieldDefinition = { id: 'releaseQuantity', type: 'number' };
export const blockedAtField: FieldDefinition = { id: 'blockedAt', type: 'datetime' };
