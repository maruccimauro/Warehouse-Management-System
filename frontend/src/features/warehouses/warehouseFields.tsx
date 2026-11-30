import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import type { SelectOption } from '@/shared/api/listing';
import { useFieldDependencies } from '@/shared/fields/fieldScopeContext';
import { useFieldColumns, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { matchesSelection } from '@/shared/fields/selectionMatch';
import { SearchHelpField, type SearchHelpFieldProps } from '@/shared/ui/searchHelp/SearchHelpField';
import type { SearchHelp } from '@/shared/ui/searchHelp/searchHelpTypes';
import { locationField, locationStatusField, warehouseField, zoneField, zoneNameField, zoneTypeField } from './warehouseFieldDefinitions';
import { useVisibleWarehouses } from './warehouseQueries';
import {
  fetchAllZones,
  locationSearchQueryKey,
  normalizeCode,
  searchLocations,
  zonesQueryKey,
  type LocationSearchRow,
  type Zone,
} from './warehousesApi';

// Datos de la estructura del depósito en el diccionario de campos (regla de diseño de
// pantallas). La zona depende del depósito y la ubicación, del depósito y de la zona: su F4 y
// su verificación se filtran por los valores de esos campos en la misma pantalla o fila, uno o
// varios, rangos incluidos, como los parámetros que una ayuda de búsqueda de SAP toma de la
// dynpro. En un formulario o un parámetro (con verificación) el campo se deshabilita mientras
// falta el depósito y se vacía cuando el depósito cambia y lo cargado deja de valer; en un
// límite de selección (sin verificación) un depósito vacío ofrece los de todos.

// Props de un control del diccionario: sirve como `as` de un formulario y de una pantalla de
// selección, como WarehouseField.
type FieldControlProps = Omit<SearchHelpFieldProps<unknown>, 'searchHelp'>;

// Un campo con verificación es de formulario o parámetro; sin ella, un límite de selección.
function isLimit(props: FieldControlProps): boolean {
  return props.check === false;
}

// Vacía el campo cuando cambian los valores de los que depende y lo cargado ya no vale. ready
// en false espera las filas nuevas antes de decidir.
function useClearWhenDependencyChanges(props: FieldControlProps, dependencyKey: string, ready: boolean, stillValid: (value: string) => boolean) {
  const seenKey = useRef(dependencyKey);
  const { value, onChange } = props;
  const limit = isLimit(props);

  useEffect(() => {
    if (seenKey.current === dependencyKey || !ready) {
      return;
    }

    seenKey.current = dependencyKey;

    if (!limit && value !== '' && !stillValid(value)) {
      onChange('', true);
    }
  }, [dependencyKey, ready, limit, value, onChange, stillValid]);
}

// Depósitos que abarca el criterio de depósito de la pantalla o la fila: los que el usuario
// opera, que ya vienen con la sesión, más los que solo consulta cuando llega su lista. Así una
// pantalla operativa no espera la lista de visibles para ofrecer las zonas. Sin depósito, un
// límite de selección abarca todos; un formulario o un parámetro, ninguno (el campo está
// inhabilitado).
function useScopedWarehouses(entries: readonly SelectOption[], limit: boolean) {
  const user = useAuthenticatedUser();
  const visible = useVisibleWarehouses();

  return useMemo(() => {
    if (entries.length === 0 && !limit) {
      return [];
    }

    const byCode = new Map([...(visible.data ?? []), ...user.warehouses].map((warehouse) => [warehouse.code, warehouse]));

    return [...byCode.values()]
      .filter((warehouse) => entries.length === 0 || matchesSelection(warehouse.code, entries))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [entries, limit, visible.data, user.warehouses]);
}

type ZoneRow = Zone & { warehouse_code: string };

function ZoneFieldControl({ includeSystem, ...props }: FieldControlProps & { includeSystem: boolean }) {
  const { t } = useTranslation('locations');
  const { t: tZones } = useTranslation('zones');
  const { entries, key } = useFieldDependencies(zoneField.dependsOn ?? []);
  const warehouseEntries = entries['warehouse'] ?? noEntries;
  const warehouses = useScopedWarehouses(warehouseEntries, isLimit(props));
  const results = useQueries({
    queries: warehouses.map((warehouse) => ({
      queryKey: zonesQueryKey(warehouse.id),
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchAllZones(warehouse.id, signal),
    })),
  });
  const loading = results.some((result) => result.isFetching);
  const dataKey = results.map((result) => result.dataUpdatedAt).join('|');
  const rows = useMemo(
    (): ZoneRow[] =>
      warehouses.flatMap((warehouse, index) =>
        (results[index]?.data ?? [])
          .filter((zone) => includeSystem || !zone.is_system)
          .map((zone) => ({ ...zone, warehouse_code: warehouse.code })),
      ),
    // results cambia de identidad en cada render; las filas cambian cuando llega una lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [warehouses, includeSystem, dataKey],
  );
  const columns = useFieldColumns<ZoneRow>(
    useMemo(
      (): FieldColumnSpec<ZoneRow>[] => [
        { field: warehouseField, value: (row) => row.warehouse_code },
        { field: zoneField, value: (row) => row.code },
        { field: zoneNameField, value: (row) => row.name },
        { field: zoneTypeField, value: (row) => row.type, overrides: { format: (value) => tZones(`types.${String(value) as Zone['type']}`) } },
      ],
      [tZones],
    ),
  );
  const stillValid = useMemo(() => (value: string) => rows.some((row) => row.code === value), [rows]);

  useClearWhenDependencyChanges(props, key, !loading, stillValid);

  const several = warehouses.length > 1;
  const searchHelp = useMemo(
    (): SearchHelp<ZoneRow> => ({
      title: t('zoneHelp.title'),
      // Con un solo depósito la columna Depósito no distingue nada.
      columns: several ? columns : columns.slice(1),
      source: { kind: 'local', rows, loading },
      criteria: ['zone', 'zoneName'],
      valueOf: (row) => row.code,
      // Con varios depósitos un código puede tener un nombre distinto en cada uno.
      descriptionOf: (row) => (several ? '' : row.name),
      normalize: normalizeCode,
      invalidMessage: (code) => t('zoneHelp.invalid', { code }),
      exportName: 'zonas',
    }),
    [t, columns, rows, loading, several],
  );
  const missingWarehouse = !isLimit(props) && warehouseEntries.length === 0;

  return <SearchHelpField {...props} disabled={props.disabled === true || missingWarehouse} searchHelp={searchHelp} />;
}

// Zona con F4 local: las zonas de los depósitos de la pantalla, pocas por depósito.
export function ZoneField(props: FieldControlProps) {
  return <ZoneFieldControl {...props} includeSystem />;
}

// Zona donde se dan de alta ubicaciones a mano: sin las zonas de sistema (recepción,
// despacho), que tienen sus ubicaciones fijas.
export function UserZoneField(props: FieldControlProps) {
  return <ZoneFieldControl {...props} includeSystem={false} />;
}

// Ubicación con F4 de servidor (E2.12): un depósito puede tener miles. Columnas fijas
// Depósito, Zona, Ubicación y Estado; la restricción por código busca por patrón (CP con
// *fragmento*). Sin tabla de verificación en el campo: la pantalla lee la ubicación al
// continuar o al grabar e informa si no existe.
export function LocationField(props: FieldControlProps) {
  const { t } = useTranslation('locations');
  const { entries, key } = useFieldDependencies(locationField.dependsOn ?? []);
  const warehouseEntries = entries['warehouse'] ?? noEntries;
  const zoneEntries = entries['zone'] ?? noEntries;
  const columns = useFieldColumns<LocationSearchRow>(
    useMemo(
      (): FieldColumnSpec<LocationSearchRow>[] => [
        { field: warehouseField, value: (row) => row.warehouse_code },
        { field: zoneField, value: (row) => row.zone_code },
        { field: locationField, value: (row) => row.code },
        { field: locationStatusField, value: (row) => row.status },
      ],
      [],
    ),
  );

  useClearWhenDependencyChanges(props, key, true, alwaysStale);

  const searchHelp = useMemo(
    (): SearchHelp<LocationSearchRow> => ({
      title: t('locationHelp.title'),
      columns,
      source: {
        kind: 'server',
        queryKey: [...locationSearchQueryKey, key],
        fetchPage: (params, signal) => searchLocations({ ...params, sort: params.sort ?? { field: 'code', desc: false } }, signal),
        filtersOf: (criteria) => ({
          ...(warehouseEntries.length === 0 ? {} : { warehouse_code: warehouseEntries }),
          ...(zoneEntries.length === 0 ? {} : { zone_code: zoneEntries }),
          ...(criteria['location'] === undefined ? {} : { code: [{ sign: 'I', option: 'CP', low: `*${criteria['location'].toUpperCase()}*` }] }),
        }),
      },
      criteria: ['location'],
      valueOf: (row) => row.code,
      descriptionOf: () => '',
      normalize: normalizeCode,
      invalidMessage: (code) => t('locationHelp.invalid', { code }),
      exportName: 'ubicaciones',
    }),
    [t, columns, key, warehouseEntries, zoneEntries],
  );
  const missingWarehouse = !isLimit(props) && warehouseEntries.length === 0;

  return <SearchHelpField {...props} check={false} disabled={props.disabled === true || missingWarehouse} searchHelp={searchHelp} />;
}

const noEntries: readonly SelectOption[] = [];
// Una ubicación de servidor no se verifica en el campo: si cambió el depósito, ya no vale.
const alwaysStale = () => false;
