import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import type { WarehouseSummary } from '@/features/auth/authApi';
import type { ListFilterValue } from '@/shared/api/listing';
import { selectionField, sortableBy, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue, selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { locationLink } from './locationLinks';
import { useDefaultWarehouse } from './useDefaultWarehouse';
import {
  aisleField,
  isSystemField,
  levelField,
  locationField,
  locationStatusField,
  maxUnitsField,
  positionField,
  rackField,
  statusReasonField,
  warehouseField,
  zoneField,
} from './warehouseFieldDefinitions';
import { useVisibleWarehouses } from './warehouseQueries';
import { locationSearchQueryKey, locationStatuses, searchLocations, type LocationSearchRow } from './warehousesApi';

const byLocation: GridSort = { columnId: 'location', desc: false };

// LX03: lista de ubicaciones (E2.12). Pantalla de selección con el depósito (obligatorio), la
// zona y la ubicación (rango, valores, patrón con * y exclusiones) y, con F8, la grilla en modo
// servidor sobre la búsqueda de ubicaciones. La zona es un campo con su F4, filtrado por el
// depósito de la pantalla, como cualquier dato del diccionario (regla de diseño de pantallas,
// punto 2): no hay un panel aparte para elegirla. Doble clic abre la ubicación.
export function LocationListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const visible = useVisibleWarehouses();
  const defaultWarehouse = useDefaultWarehouse();
  const [result, setResult] = useState<{ warehouse: WarehouseSummary; values: SelectionValues }>();
  useScreenContext(result === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(warehouseField, tFields, { kind: 'parameter', required: true }),
      selectionField(zoneField, tFields, { kind: 'selectOptions', filter: 'zone_code' }),
      selectionField(locationField, tFields, { kind: 'selectOptions', filter: 'code' }),
    ],
    [tFields],
  );
  const selection = useSelectionScreen(fields, { warehouse: defaultWarehouse ?? '' });

  const execute = () => {
    const values = selection.validate(show);
    const code = values === undefined ? undefined : parameterValue(values, 'warehouse');
    const warehouse = visible.data?.find((candidate) => candidate.code === code);

    if (values !== undefined && warehouse !== undefined) {
      setResult({ warehouse, values });
    }
  };

  if (result === undefined) {
    return <ListSelection selection={selection} onExecute={execute} />;
  }

  return (
    <LocationResult
      warehouse={result.warehouse}
      filters={{ ...selectionFilters(fields, result.values), warehouse_code: [{ sign: 'I', option: 'EQ', low: result.warehouse.code }] }}
      onBack={() => {
        setResult(undefined);
      }}
    />
  );
}

function ListSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('locations');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('list.selection')} onMessage={show} />
      <InfoNotice>{t('list.hint')}</InfoNotice>
    </div>
  );
}

interface LocationResultProps {
  warehouse: WarehouseSummary;
  filters: Record<string, ListFilterValue>;
  onBack: () => void;
}

function LocationResult({ warehouse, filters, onBack }: LocationResultProps) {
  const { t } = useTranslation('locations');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const navigate = useNavigate();

  useTransactionActions({ back: onBack });

  // Zona y ubicación se acotan en la pantalla de selección, que admite rangos y patrones; la
  // grilla filtra además por estado y por si la ubicación es de sistema.
  const columns = useFieldColumns(
    useMemo(
      (): FieldColumnSpec<LocationSearchRow>[] => [
        { field: locationField, value: (row) => row.code, overrides: sortableBy('code') },
        { field: zoneField, value: (row) => row.zone_code, overrides: sortableBy('zone_code') },
        { field: aisleField, value: (row) => row.aisle, overrides: sortableBy('aisle') },
        { field: rackField, value: (row) => row.rack, overrides: sortableBy('rack') },
        { field: levelField, value: (row) => row.level, overrides: sortableBy('level') },
        { field: positionField, value: (row) => row.position },
        {
          field: locationStatusField,
          value: (row) => row.status,
          overrides: {
            field: 'status',
            sortable: true,
            filter: 'in',
            options: locationStatuses.map((status) => ({ value: status, label: tFields(`locationStatus.values.${status}`) })),
          },
        },
        { field: statusReasonField, value: (row) => row.status_reason },
        { field: maxUnitsField, value: (row) => row.max_units },
        {
          field: isSystemField,
          value: (row) => (row.is_system ? '1' : '0'),
          overrides: {
            field: 'is_system',
            filter: 'equals',
            options: [
              { value: '1', label: tFields('isSystem.values.yes') },
              { value: '0', label: tFields('isSystem.values.no') },
            ],
          },
        },
      ],
      [tFields],
    ),
  );

  const source = useMemo(
    (): GridSource<LocationSearchRow> => ({
      kind: 'server',
      queryKey: [...locationSearchQueryKey, 'list', filters],
      fetchPage: (params, signal) => searchLocations({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );
  const exportName = `ubicaciones-${warehouse.code.toLowerCase()}`;

  return (
    <div className="grid gap-3">
      <p className="font-medium">{t('detail.warehouse', { code: warehouse.code, name: warehouse.name })}</p>
      <DataGrid
        label={t('list.title', { code: warehouse.code })}
        columns={columns}
        source={source}
        rowKey={(row) => row.id}
        exportName={exportName}
        onMessage={show}
        onRowActivate={(row) => {
          void navigate(locationLink('LS03N', warehouse.code, row.code));
        }}
        initialSort={byLocation}
      />
    </div>
  );
}
