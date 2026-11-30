import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { barcodeField, baseUomField, categoryField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { categoryPaths, useCategories } from '@/features/catalog/catalogQueries';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { locationField, warehouseField, zoneField } from '@/features/warehouses/warehouseFieldDefinitions';
import type { ListFilterValue } from '@/shared/api/listing';
import { selectionField, sortableBy, unfiltered, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue, selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { availableField, blockedField, lastMovementField, onHandField, reservedField } from './inventoryFieldDefinitions';
import { movementsLink } from './movementApi';
import { fetchStocks, stocksQueryKey, type Stock } from './stockApi';

const bySku: GridSort = { columnId: 'sku', desc: false };

// MMBE: lista de stock (E3.15). Pantalla de selección con depósito, SKU, ubicación y zona como
// criterios (valores, rangos, patrón con * y exclusiones), código de barras exacto y categoría;
// el depósito parte del parámetro LGN. Con F8, la grilla en modo servidor con físico,
// reservado, bloqueado y disponible por artículo y ubicación, dentro del alcance de consulta
// (REG-005). Solo lista existencias con físico: una fila que quedó en cero no es stock. Doble
// clic o Enter en una existencia abre sus movimientos en MB51 (E3.16). Los campos y las
// columnas salen del diccionario: SKU, ubicación y zona llevan su F4, y la zona y la ubicación
// se filtran por los depósitos de la selección.
export function StockListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const categories = useCategories();
  const defaultWarehouse = useDefaultWarehouse();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(warehouseField, tFields, { kind: 'selectOptions', filter: 'warehouse_code' }),
      selectionField(skuField, tFields, { kind: 'selectOptions' }),
      selectionField(barcodeField, tFields, { kind: 'parameter' }),
      selectionField(locationField, tFields, { kind: 'selectOptions', filter: 'location_code' }),
      selectionField(zoneField, tFields, { kind: 'selectOptions', filter: 'zone_code' }),
      // Con su tabla de verificación: una categoría inexistente no acota.
      selectionField(categoryField, tFields, { kind: 'parameter' }),
    ],
    [tFields],
  );
  const selection = useSelectionScreen(fields, {
    warehouse: defaultWarehouse === undefined ? [] : [{ sign: 'I', option: 'EQ', low: defaultWarehouse }],
  });

  const execute = () => {
    const validated = selection.validate(show);

    if (validated !== undefined) {
      setValues(validated);
    }
  };

  const filters = useMemo((): Record<string, ListFilterValue> | undefined => {
    if (values === undefined) {
      return undefined;
    }

    const paths = categoryPaths(categories.data ?? []);
    const category = parameterValue(values, 'category');
    const categoryId = [...paths.entries()].find(([, path]) => path === category)?.[0];
    const barcode = parameterValue(values, 'barcode').trim();

    return {
      ...selectionFilters(fields, values),
      ...(barcode === '' ? {} : { barcode }),
      ...(categoryId === undefined ? {} : { category_id: [String(categoryId)] }),
    };
  }, [values, fields, categories.data]);

  if (filters === undefined) {
    return <StockSelection selection={selection} onExecute={execute} />;
  }

  return (
    <StockResult
      filters={filters}
      onBack={() => {
        setValues(undefined);
      }}
    />
  );
}

function StockSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('stock');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('list.selection')} onMessage={show} />
      <InfoNotice>{t('list.hint')}</InfoNotice>
    </div>
  );
}

// Los criterios se acotan en la pantalla de selección; la grilla ordena solo por los campos que
// el listado del backend declara.
const stockColumns: readonly FieldColumnSpec<Stock>[] = [
  { field: warehouseField, value: (row) => row.warehouse_code, overrides: sortableBy('warehouse_code') },
  { field: skuField, value: (row) => row.sku, overrides: sortableBy('sku') },
  { field: productNameField, value: (row) => row.product_name, overrides: unfiltered },
  { field: locationField, value: (row) => row.location_code, overrides: sortableBy('location_code') },
  { field: zoneField, value: (row) => row.zone_code, overrides: sortableBy('zone_code') },
  { field: onHandField, value: (row) => row.quantity_on_hand, overrides: sortableBy('quantity_on_hand') },
  { field: reservedField, value: (row) => row.quantity_reserved, overrides: unfiltered },
  { field: blockedField, value: (row) => row.quantity_blocked, overrides: unfiltered },
  { field: availableField, value: (row) => row.quantity_available, overrides: unfiltered },
  { field: baseUomField, value: (row) => row.base_uom_code, overrides: unfiltered },
  { field: lastMovementField, value: (row) => row.last_movement_at, overrides: sortableBy('last_movement_at') },
];

function StockResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('stock');
  const { show } = useStatusBar();
  const navigate = useNavigate();
  const columns = useFieldColumns(stockColumns);

  useTransactionActions({ back: onBack });

  const source = useMemo(
    (): GridSource<Stock> => ({
      kind: 'server',
      queryKey: [...stocksQueryKey, 'list', filters],
      fetchPage: (params, signal) => fetchStocks({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );
  const exportName = 'stock';

  return (
    <DataGrid
      label={t('list.title')}
      columns={columns}
      source={source}
      rowKey={(row) => row.id}
      exportName={exportName}
      onMessage={show}
      initialSort={bySku}
      onRowActivate={(row) => {
        void navigate(movementsLink({ warehouse: row.warehouse_code ?? '', sku: row.sku ?? '', location: row.location_code ?? '' }));
      }}
    />
  );
}
