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
