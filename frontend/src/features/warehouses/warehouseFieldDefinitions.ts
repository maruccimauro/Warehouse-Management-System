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
export const aisleField: FieldDefinition = { id: 'aisle' };
export const rackField: FieldDefinition = { id: 'rack' };
export const levelField: FieldDefinition = { id: 'level' };
export const positionField: FieldDefinition = { id: 'position' };
export const statusReasonField: FieldDefinition = { id: 'statusReason' };
export const maxUnitsField: FieldDefinition = { id: 'maxUnits', type: 'number' };
// Ubicación de sistema (recepción, despacho): el valor es '1' o '0', como su filtro.
export const isSystemField: FieldDefinition = { id: 'isSystem', format: (value, t) => t(`isSystem.values.${value === '1' ? 'yes' : 'no'}`) };
