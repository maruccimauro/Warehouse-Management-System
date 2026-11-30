import type { FieldDefinition } from '@/shared/fields/fieldDefinition';
import { CategoryField, ProductField } from './CatalogFields';
import { normalizeSku, type ProductStatus } from './catalogApi';

// Datos del catálogo en el diccionario de campos (regla de diseño de pantallas, punto 2). El
// artículo se identifica por su SKU: el campo lleva el F4 de servidor del catálogo.
export const skuField: FieldDefinition = { id: 'sku', control: ProductField, normalize: normalizeSku };
export const productNameField: FieldDefinition = { id: 'productName' };
export const barcodeField: FieldDefinition = { id: 'barcode' };
// La categoría se escribe como ruta desde la raíz y se verifica contra las categorías.
export const categoryField: FieldDefinition = { id: 'category', control: CategoryField };
export const baseUomField: FieldDefinition = { id: 'baseUom' };
export const productStatusField: FieldDefinition = {
  id: 'productStatus',
  format: (value, t) => t(`productStatus.values.${String(value) as ProductStatus}`),
};
export const weightGramsField: FieldDefinition = { id: 'weightGrams', type: 'number' };
