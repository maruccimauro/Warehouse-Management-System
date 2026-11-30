import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import type { ListFilterValue } from '@/shared/api/listing';
import { selectionField, sortableBy, unfiltered, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue, selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { fetchProducts, productsQueryKey, productStatuses, type Product } from './catalogApi';
import {
  barcodeField,
  baseUomField,
  categoryField,
  productNameField,
  productStatusField,
  skuField,
  weightGramsField,
} from './catalogFieldDefinitions';
import { categoryPaths, useCategories, useUnits } from './catalogQueries';
import { productLink } from './productLinks';

const bySku: GridSort = { columnId: 'sku', desc: false };

// MM60: lista de productos (E2.13, D7). Pantalla de selección con SKU (valores, rangos, patrón
// con * y exclusiones), nombre por fragmento, código de barras exacto y categoría; con F8, la
// grilla en modo servidor, que filtra además por estado. Doble clic abre la visualización. Los
// campos y las columnas salen del diccionario: el SKU lleva el F4 del catálogo.
export function ProductListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const categories = useCategories();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(skuField, tFields, { kind: 'selectOptions' }),
      selectionField(productNameField, tFields, { kind: 'parameter' }),
      selectionField(barcodeField, tFields, { kind: 'parameter' }),
      // Con su tabla de verificación: una categoría inexistente no acota.
      selectionField(categoryField, tFields, { kind: 'parameter' }),
    ],
    [tFields],
  );
  const selection = useSelectionScreen(fields, {});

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
    const name = parameterValue(values, 'productName').trim();
    const barcode = parameterValue(values, 'barcode').trim();

    return {
      ...selectionFilters(fields, values),
      ...(name === '' ? {} : { name }),
      ...(barcode === '' ? {} : { barcode }),
      ...(categoryId === undefined ? {} : { category_id: String(categoryId) }),
    };
  }, [values, fields, categories.data]);

  if (filters === undefined) {
    return <ListSelection selection={selection} onExecute={execute} />;
  }

  return (
    <ProductResult
      filters={filters}
      onBack={() => {
        setValues(undefined);
      }}
    />
  );
}

function ListSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('products');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('list.selection')} onMessage={show} />
      <InfoNotice>{t('list.hint')}</InfoNotice>
    </div>
  );
}

function ProductResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('products');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const navigate = useNavigate();
  const categories = useCategories();
  const units = useUnits();

  useTransactionActions({ back: onBack });

  const paths = useMemo(() => categoryPaths(categories.data ?? []), [categories.data]);
  const unitCodes = useMemo(() => new Map((units.data ?? []).map((unit) => [unit.id, unit.code])), [units.data]);

  // SKU, nombre, código de barras y categoría se acotan en la pantalla de selección.
  const columns = useFieldColumns(
    useMemo(
      (): FieldColumnSpec<Product>[] => [
        { field: skuField, value: (row) => row.sku, overrides: sortableBy('sku') },
        { field: productNameField, value: (row) => row.name, overrides: sortableBy('name') },
        { field: barcodeField, value: (row) => row.barcode, overrides: unfiltered },
        { field: categoryField, value: (row) => (row.category_id === null ? '' : (paths.get(row.category_id) ?? '')), overrides: unfiltered },
        { field: baseUomField, value: (row) => unitCodes.get(row.base_uom_id) ?? '', overrides: unfiltered },
        {
          field: productStatusField,
          value: (row) => row.status,
          overrides: { field: 'status', filter: 'in', options: productStatuses.map((status) => ({ value: status, label: tFields(`productStatus.values.${status}`) })) },
        },
        { field: weightGramsField, value: (row) => row.weight_grams, overrides: unfiltered },
      ],
      [tFields, paths, unitCodes],
    ),
  );

  const source = useMemo(
    (): GridSource<Product> => ({
      kind: 'server',
      queryKey: [...productsQueryKey, 'list', filters],
      fetchPage: (params, signal) => fetchProducts({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );

  const exportName = 'productos';

  return (
    <DataGrid
      label={t('list.title')}
      columns={columns}
      source={source}
      rowKey={(row) => row.id}
      exportName={exportName}
      onMessage={show}
      onRowActivate={(row) => {
        void navigate(productLink('MM03', row.sku));
      }}
      initialSort={bySku}
    />
  );
}
