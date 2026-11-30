import type { FieldDefinition } from '@/shared/fields/fieldDefinition';

// Datos de un artículo en un depósito en el diccionario de campos (regla de diseño de
// pantallas, punto 2). No se suman: son valores por artículo, no cantidades de stock.
export const minStockField: FieldDefinition = { id: 'minStock', type: 'number' };
export const adjustmentInThresholdField: FieldDefinition = { id: 'adjustmentInThreshold', type: 'number' };
export const adjustmentOutThresholdField: FieldDefinition = { id: 'adjustmentOutThreshold', type: 'number' };
