import type { FieldDefinition } from '@/shared/fields/fieldDefinition';
import { LocationField, ZoneField } from './warehouseFields';
import { VisibleWarehouseField } from './WarehouseField';
import { normalizeCode, type LocationStatus } from './warehousesApi';

// Datos de la estructura del depósito en el diccionario de campos (regla de diseño de
// pantallas): la zona depende del depósito y la ubicación, del depósito y de la zona. Los
// controles son declaraciones de función, así que la referencia circular con warehouseFields
// (que arma sus columnas con estas definiciones al renderizar) no deja nada sin inicializar.
export const warehouseField: FieldDefinition = { id: 'warehouse', control: VisibleWarehouseField, normalize: normalizeCode };
export const zoneField: FieldDefinition = { id: 'zone', control: ZoneField, normalize: normalizeCode, dependsOn: ['warehouse'] };
export const zoneNameField: FieldDefinition = { id: 'zoneName' };
export const zoneTypeField: FieldDefinition = { id: 'zoneType' };
export const locationField: FieldDefinition = { id: 'location', control: LocationField, normalize: normalizeCode, dependsOn: ['warehouse', 'zone'] };
export const locationStatusField: FieldDefinition = {
  id: 'locationStatus',
  format: (value, t) => t(`locationStatus.values.${String(value) as LocationStatus}`),
};
