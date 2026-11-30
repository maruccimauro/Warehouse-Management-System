import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { userField } from '@/features/users/userFieldDefinitions';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { locationField, warehouseField } from '@/features/warehouses/warehouseFieldDefinitions';
import type { ListFilterValue, SelectOption } from '@/shared/api/listing';
import { selectionField, sortableBy, unfiltered, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import {
  balanceAfterField,
  itemField,
  movementCodeField,
  movementNameField,
  operationField,
  postedAtField,
  quantityField,
} from './inventoryFieldDefinitions';
import { MovementCode } from './MovementCode';
import { fetchMovements, ledgerLinkParams, ledgerQueryKey, operationLink, type Movement } from './movementApi';

const newestFirst: GridSort = { columnId: 'postedAt', desc: true };

function single(value: string | null): SelectOption[] {
  return value === null || value === '' ? [] : [{ sign: 'I', option: 'EQ', low: value }];
}

// MB51: lista de movimientos (E3.16). Pantalla de selección con depósito, SKU, ubicación,
// código de movimiento, usuario y fecha (rango con calendario, D6); el depósito parte del
// parámetro LGN. Con F8, la grilla en modo cursor sobre el libro (D5): del más reciente al más
// antiguo, sin total, dentro del alcance de consulta (REG-005). Doble clic o Enter en una línea
// abre su operación en MB03. MMBE la abre con depósito, SKU y ubicación de una existencia. Los
// campos y las columnas salen del diccionario: SKU, ubicación y usuario llevan su F4, y la
// ubicación se filtra por los depósitos de la selección.
export function MovementListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const defaultWarehouse = useDefaultWarehouse();
  const [searchParams] = useSearchParams();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(warehouseField, tFields, { kind: 'selectOptions', filter: 'warehouse_code' }),
      selectionField(skuField, tFields, { kind: 'selectOptions' }),
      selectionField(locationField, tFields, { kind: 'selectOptions', filter: 'location_code' }),
      selectionField(movementCodeField, tFields, { kind: 'selectOptions', filter: 'movement_code', type: 'integer' }),
      selectionField(userField, tFields, { kind: 'selectOptions', filter: 'username' }),
      selectionField(postedAtField, tFields, { kind: 'selectOptions', filter: 'created_at', type: 'date' }),
    ],
    [tFields],
  );

  // Abierta desde una existencia (MMBE): los criterios llegan en la URL y reemplazan al LGN.
  const linked = searchParams.has(ledgerLinkParams.sku);
  const selection = useSelectionScreen(
    fields,
    linked
      ? {
          warehouse: single(searchParams.get(ledgerLinkParams.warehouse)),
          sku: single(searchParams.get(ledgerLinkParams.sku)),
          location: single(searchParams.get(ledgerLinkParams.location)),
        }
      : { warehouse: single(defaultWarehouse ?? null) },
  );

  const execute = () => {
    const validated = selection.validate(show);

    if (validated !== undefined) {
      setValues(validated);
    }
  };

  const filters = useMemo(
    (): Record<string, ListFilterValue> | undefined => (values === undefined ? undefined : selectionFilters(fields, values)),
    [values, fields],
  );

  if (filters === undefined) {
    return <MovementSelection selection={selection} onExecute={execute} />;
  }

  return (
    <MovementResult
      filters={filters}
      onBack={() => {
        setValues(undefined);
      }}
    />
  );
}

function MovementSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('movements.selection')} onMessage={show} />
      <InfoNotice>{t('movements.hint')}</InfoNotice>
    </div>
  );
}

// Los criterios se acotan en la pantalla de selección; el libro ordena solo por fecha.
const movementColumns: readonly FieldColumnSpec<Movement>[] = [
  { field: postedAtField, value: (row) => row.created_at, overrides: sortableBy('created_at') },
  { field: warehouseField, value: (row) => row.warehouse_code, overrides: unfiltered },
  { field: operationField, value: (row) => row.operation_number, overrides: unfiltered },
  { field: itemField, value: (row) => row.item_number, overrides: unfiltered },
  {
    field: movementCodeField,
    value: (row) => row.movement_code,
    overrides: { format: (value) => String(value), cell: (row) => <MovementCode code={row.movement_code} />, filter: false },
  },
  { field: movementNameField, value: (row) => row.movement_name, overrides: unfiltered },
  { field: skuField, value: (row) => row.sku, overrides: unfiltered },
  { field: productNameField, value: (row) => row.product_name, overrides: unfiltered },
  { field: locationField, value: (row) => row.location_code, overrides: unfiltered },
  { field: quantityField, value: (row) => row.delta, overrides: unfiltered },
  { field: baseUomField, value: (row) => row.base_uom_code, overrides: unfiltered },
  { field: balanceAfterField, value: (row) => row.balance_after, overrides: unfiltered },
  { field: userField, value: (row) => row.performed_by_username, overrides: unfiltered },
];

function MovementResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();
  const navigate = useNavigate();

  useTransactionActions({ back: onBack });

  const columns = useFieldColumns(movementColumns);

  const source = useMemo(
    (): GridSource<Movement> => ({
      kind: 'cursor',
      queryKey: [...ledgerQueryKey, 'movements', filters],
      fetchPage: (params, signal) => fetchMovements({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );

  const exportName = 'movimientos';

  return (
    <DataGrid
      label={t('movements.title')}
      columns={columns}
      source={source}
      rowKey={(row) => row.id}
      exportName={exportName}
      onMessage={show}
      initialSort={newestFirst}
      onRowActivate={(row) => {
        void navigate(operationLink(row.operation_number));
      }}
    />
  );
}
