import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { normalizeSku } from '@/features/catalog/catalogApi';
import { normalizeUsername } from '@/features/users/usersApi';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { VisibleWarehouseField } from '@/features/warehouses/WarehouseField';
import { normalizeCode } from '@/features/warehouses/warehousesApi';
import type { ListFilterValue, SelectOption } from '@/shared/api/listing';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridColumn, GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { MovementCode } from './MovementCode';
import { fetchMovements, ledgerLinkParams, ledgerQueryKey, operationLink, type Movement } from './movementApi';

const newestFirst: GridSort = { columnId: 'created_at', desc: true };

function single(value: string | null): SelectOption[] {
  return value === null || value === '' ? [] : [{ sign: 'I', option: 'EQ', low: value }];
}

// MB51: lista de movimientos (E3.16). Pantalla de selección con depósito, SKU, ubicación,
// código de movimiento, usuario y fecha (rango con calendario, D6); el depósito parte del
// parámetro LGN. Con F8, la grilla en modo cursor sobre el libro (D5): del más reciente al más
// antiguo, sin total, dentro del alcance de consulta (REG-005). Doble clic o Enter en una línea
// abre su operación en MB03. MMBE la abre con depósito, SKU y ubicación de una existencia.
export function MovementListTransaction() {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();
  const defaultWarehouse = useDefaultWarehouse();
  const [searchParams] = useSearchParams();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      { kind: 'selectOptions', id: 'warehouse', field: 'warehouse_code', label: t('fields.warehouse'), as: VisibleWarehouseField },
      { kind: 'selectOptions', id: 'sku', label: t('fields.sku'), normalize: normalizeSku },
      { kind: 'selectOptions', id: 'location', field: 'location_code', label: t('fields.location'), normalize: normalizeCode },
      { kind: 'selectOptions', id: 'movementCode', field: 'movement_code', label: t('fields.movementCode'), type: 'integer' },
      { kind: 'selectOptions', id: 'user', field: 'username', label: t('fields.user'), normalize: normalizeUsername },
      { kind: 'selectOptions', id: 'date', field: 'created_at', label: t('fields.date'), type: 'date' },
    ],
    [t],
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

function MovementResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();
  const navigate = useNavigate();

  useTransactionActions({ back: onBack });

  // Los criterios se acotan en la pantalla de selección; el libro ordena solo por fecha.
  const columns = useMemo(
    (): GridColumn<Movement>[] => [
      {
        id: 'created_at',
        header: t('fields.createdAt'),
        value: (row) => row.created_at,
        type: 'datetime',
        sortable: true,
        filter: false,
      },
      { id: 'warehouse_code', header: t('fields.warehouse'), value: (row) => row.warehouse_code, filter: false },
      { id: 'operation_number', header: t('fields.operation'), value: (row) => row.operation_number, filter: false },
      { id: 'item_number', header: t('fields.item'), value: (row) => row.item_number, type: 'number', filter: false },
      {
        id: 'movement_code',
        header: t('fields.movementCodeShort'),
        value: (row) => row.movement_code,
        format: (value) => String(value),
        cell: (row) => <MovementCode code={row.movement_code} />,
        filter: false,
      },
      { id: 'movement_name', header: t('fields.movementName'), value: (row) => row.movement_name, filter: false },
      { id: 'sku', header: t('fields.sku'), value: (row) => row.sku, filter: false },
      { id: 'product_name', header: t('fields.productName'), value: (row) => row.product_name, filter: false },
      { id: 'location_code', header: t('fields.location'), value: (row) => row.location_code, filter: false },
      { id: 'delta', header: t('fields.quantity'), value: (row) => row.delta, type: 'number', filter: false },
      { id: 'base_uom_code', header: t('fields.baseUom'), value: (row) => row.base_uom_code, filter: false },
      { id: 'balance_after', header: t('fields.balanceAfter'), value: (row) => row.balance_after, type: 'number', filter: false },
      { id: 'performed_by_username', header: t('fields.user'), value: (row) => row.performed_by_username, filter: false },
    ],
    [t],
  );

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
