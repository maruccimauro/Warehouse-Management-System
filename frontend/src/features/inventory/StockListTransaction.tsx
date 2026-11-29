import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { CategoryField } from '@/features/catalog/CatalogFields';
import { normalizeSku } from '@/features/catalog/catalogApi';
import { categoryPaths, useCategories } from '@/features/catalog/catalogQueries';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { VisibleWarehouseField } from '@/features/warehouses/WarehouseField';
import { normalizeCode } from '@/features/warehouses/warehousesApi';
import type { ListFilterValue } from '@/shared/api/listing';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridColumn, GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue, selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionInputProps, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { movementsLink } from './movementApi';
import { fetchStocks, stocksQueryKey, type Stock } from './stockApi';

const bySku: GridSort = { columnId: 'sku', desc: false };

// MMBE: lista de stock (E3.15). Pantalla de selección con depósito, SKU, ubicación y zona como
// criterios (valores, rangos, patrón con * y exclusiones), código de barras exacto y categoría;
// el depósito parte del parámetro LGN. Con F8, la grilla en modo servidor con físico,
// reservado, bloqueado y disponible por artículo y ubicación, dentro del alcance de consulta
// (REG-005). Solo lista existencias con físico: una fila que quedó en cero no es stock. Doble
// clic o Enter en una existencia abre sus movimientos en MB51 (E3.16).
export function StockListTransaction() {
  const { t } = useTranslation('stock');
  const { show } = useStatusBar();
  const categories = useCategories();
  const defaultWarehouse = useDefaultWarehouse();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      { kind: 'selectOptions', id: 'warehouse', field: 'warehouse_code', label: t('fields.warehouse'), as: VisibleWarehouseField },
      { kind: 'selectOptions', id: 'sku', label: t('fields.sku'), normalize: normalizeSku },
      { kind: 'parameter', id: 'barcode', label: t('fields.barcode') },
      { kind: 'selectOptions', id: 'location', field: 'location_code', label: t('fields.location'), normalize: normalizeCode },
      { kind: 'selectOptions', id: 'zone', field: 'zone_code', label: t('fields.zone'), normalize: normalizeCode },
      { kind: 'parameter', id: 'category', label: t('fields.category'), as: CategoryInput },
    ],
    [t],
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

function quantityColumn(id: string, header: string, value: (row: Stock) => number): GridColumn<Stock> {
  return { id, header, value, type: 'number', filter: false };
}

function StockResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('stock');
  const { show } = useStatusBar();
  const navigate = useNavigate();

  useTransactionActions({ back: onBack });

  // Los criterios se acotan en la pantalla de selección; la grilla ordena solo por los campos
  // que el listado del backend declara.
  const columns = useMemo(
    (): GridColumn<Stock>[] => [
      { id: 'warehouse_code', header: t('fields.warehouse'), value: (row) => row.warehouse_code, sortable: true, filter: false },
      { id: 'sku', header: t('fields.sku'), value: (row) => row.sku, sortable: true, filter: false },
      { id: 'product_name', header: t('fields.productName'), value: (row) => row.product_name, filter: false },
      { id: 'location_code', header: t('fields.location'), value: (row) => row.location_code, sortable: true, filter: false },
      { id: 'zone_code', header: t('fields.zone'), value: (row) => row.zone_code, sortable: true, filter: false },
      { ...quantityColumn('quantity_on_hand', t('fields.onHand'), (row) => row.quantity_on_hand), sortable: true },
      quantityColumn('quantity_reserved', t('fields.reserved'), (row) => row.quantity_reserved),
      quantityColumn('quantity_blocked', t('fields.blocked'), (row) => row.quantity_blocked),
      quantityColumn('quantity_available', t('fields.available'), (row) => row.quantity_available),
      { id: 'base_uom_code', header: t('fields.baseUom'), value: (row) => row.base_uom_code, filter: false },
      {
        id: 'last_movement_at',
        header: t('fields.lastMovement'),
        value: (row) => row.last_movement_at,
        type: 'datetime',
        sortable: true,
        filter: false,
      },
    ],
    [t],
  );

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

// Categoría con F4 local, con su tabla de verificación: una categoría inexistente no acota.
function CategoryInput(props: SelectionInputProps) {
  return <CategoryField {...props} />;
}
