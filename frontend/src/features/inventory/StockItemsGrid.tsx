import { useQueries } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useStatusBar } from '@/app/shell/statusMessages';
import { normalizeSku, productsQueryKey, resolveProduct, type Product } from '@/features/catalog/catalogApi';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { useUnits } from '@/features/catalog/catalogQueries';
import { locationField } from '@/features/warehouses/warehouseFieldDefinitions';
import { useFieldColumns, type FieldColumnSpec, type FieldDefinition } from '@/shared/fields/fieldDefinition';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { SelectionInputProps } from '@/shared/ui/selection/selectionTypes';
import { itemField, quantityField } from './inventoryFieldDefinitions';
import { formatItemNumber, itemNumberAt } from './itemNumbers';
import { maxDocumentItems } from './stockPostingApi';
import { isCompleteRow, itemFieldsOf, visibleItemRows, type ItemField, type ItemRow } from './useStockDocument';

type DynamicT = (key: string, options?: Record<string, unknown>) => string;

// Fila de la grilla: la posición del documento con su número, si se puede editar y el artículo
// leído para mostrar descripción y unidad.
export interface GridItem<L extends string> {
  row: ItemRow<L>;
  index: number;
  enabled: boolean;
  product: Product | undefined;
  unit: string;
}

interface StockItemsGridProps<L extends string> {
  rows: readonly ItemRow<L>[];
  invalidRow: number | undefined;
  locationFields: readonly L[];
  locked: boolean;
  // Indicación debajo de la grilla, ya traducida (qué identifica una fila en esta transacción).
  hint: string;
  cellId: (key: number, field: ItemField<L>) => string;
  onChange: (key: number, field: ItemField<L>, value: string) => void;
  // Columnas propias de la transacción, después de la unidad (el motivo y las notas de cada
  // posición de un bloqueo). Tienen que ser estables (useMemo).
  extraColumns?: readonly FieldColumnSpec<GridItem<L>>[];
}

const noExtraColumns: readonly never[] = [];

// Espera antes de leer el artículo escrito, para no consultar el catálogo en cada tecla.
const productLookupDelay = 300;

// Base del nombre del CSV de la grilla.
const exportName = 'posiciones';

// Grilla de posiciones de un documento de stock (regla de diseño de pantallas, punto 5): una
// DataGrid con filtro, orden, disposición y exportación, cuyas celdas de entrada son los
// controles del diccionario (el F4 viene con el dato). Diez filas visibles; cada fila se
// habilita al completar la anterior. Descripción y UM salen del artículo y no se editan. Cada
// control se nombra con su columna y su posición, y F1 abre la ayuda de la columna
// (data-help-field con el nombre del campo de la transacción).
export function StockItemsGrid<L extends string>({
  rows,
  invalidRow,
  locationFields,
  locked,
  hint,
  cellId,
  onChange,
  extraColumns = noExtraColumns,
}: StockItemsGridProps<L>) {
  const { t } = useTranslation('stockOperations');
  const label = t as unknown as DynamicT;
  const { show } = useStatusBar();
  const units = useUnits();
  const products = useSettledProducts(rows);
  const fields = useMemo(() => itemFieldsOf(locationFields), [locationFields]);

  const items = useMemo(
    (): GridItem<L>[] =>
      rows.map((row, index) => {
        const previous = rows[index - 1];
        const product = products.get(normalizeSku(row.sku));
        const empty = fields.every((field) => row[field].trim() === '');

        return {
          row,
          index,
          // Una fila con datos sigue editable aunque se vacíe la anterior: así se quita una
          // posición del medio sin perder las siguientes.
          enabled: previous === undefined || isCompleteRow(previous, fields) || !empty,
          product,
          unit: product === undefined ? '' : (units.data?.find((unit) => unit.id === product.base_uom_id)?.code ?? ''),
        };
      }),
    [rows, products, fields, units.data],
  );

  const specs = useMemo((): FieldColumnSpec<GridItem<L>>[] => {
    const headerOf = (field: ItemField<L> | 'item' | 'productName' | 'baseUom') => label(`fields.${field}`);
    const entryCell = (field: ItemField<L>, definition: FieldDefinition) => (item: GridItem<L>) => {
      // Los controles del diccionario pasan sus props al campo con F4, que marca el error.
      const Control = definition.control as ComponentType<SelectionInputProps & { 'aria-invalid'?: boolean }>;

      return (
        <EntryCell field={field} labelText={`${headerOf(field)} ${formatItemNumber(itemNumberAt(item.index))}`} labelId={`${cellId(item.row.key, field)}-label`}>
          <Control
            id={cellId(item.row.key, field)}
            value={item.row[field]}
            aria-labelledby={`${cellId(item.row.key, field)}-label`}
            aria-invalid={invalidRow === item.index}
            disabled={locked || !item.enabled}
            onChange={(value) => {
              onChange(item.row.key, field, value);
            }}
            onMessage={show}
          />
        </EntryCell>
      );
    };

    return [
      { field: itemField, value: (item) => itemNumberAt(item.index), overrides: { header: headerOf('item') } },
      { field: skuField, value: (item) => item.row.sku, overrides: { header: headerOf('sku'), cell: entryCell('sku', skuField) } },
      { field: productNameField, value: (item) => item.product?.name ?? '', overrides: { header: headerOf('productName') } },
      ...locationFields.map(
        (field): FieldColumnSpec<GridItem<L>> => ({
          field: locationField,
          value: (item) => item.row[field],
          overrides: { id: field, header: headerOf(field), cell: entryCell(field, locationField) },
        }),
      ),
      {
        field: quantityField,
        value: (item) => (item.row.quantity.trim() === '' ? null : Number(item.row.quantity)),
        overrides: {
          header: headerOf('quantity'),
          // Una grilla de entrada no suma: la cantidad de cada posición está en su unidad.
          summable: false,
          cell: (item) => (
            <EntryCell field={quantityField.id} labelText={`${headerOf('quantity')} ${formatItemNumber(itemNumberAt(item.index))}`} labelId={`${cellId(item.row.key, 'quantity')}-label`}>
              <input
                id={cellId(item.row.key, 'quantity')}
                className="field-input w-28 text-end"
                inputMode="numeric"
                autoComplete="off"
                aria-labelledby={`${cellId(item.row.key, 'quantity')}-label`}
                aria-invalid={invalidRow === item.index || undefined}
                readOnly={locked}
                disabled={!item.enabled}
                value={item.row.quantity}
                onChange={(event) => {
                  onChange(item.row.key, 'quantity', event.target.value);
                }}
              />
            </EntryCell>
          ),
        },
      },
      { field: baseUomField, value: (item) => item.unit, overrides: { header: headerOf('baseUom') } },
      ...extraColumns,
    ];
  }, [label, locationFields, cellId, invalidRow, locked, show, onChange, extraColumns]);
  const columns = useFieldColumns(specs);
  const full = rows.length >= maxDocumentItems;

  return (
    <div className="grid gap-1">
      <DataGrid
        label={t('sections.items')}
        columns={columns}
        source={{ kind: 'local', rows: items }}
        rowKey={(item) => item.row.key}
        exportName={exportName}
        onMessage={show}
        visibleRows={visibleItemRows}
        isRowInvalid={(item) => item.index === invalidRow}
        showCount={false}
      />
      <span className="text-xs text-ink-muted">{full ? t('items.limit', { max: maxDocumentItems }) : hint}</span>
    </div>
  );
}

interface EntryCellProps {
  field: string;
  labelText: string;
  labelId: string;
  children: ReactNode;
}

// Celda de entrada: nombre accesible "Artículo 0010" y clave de ayuda F1 del campo.
export function EntryCell({ field, labelText, labelId, children }: EntryCellProps) {
  return (
    <div data-help-field={field}>
      <span id={labelId} className="visually-hidden">
        {labelText}
      </span>
      {children}
    </div>
  );
}

// Artículos de las filas, leídos cuando lo escrito deja de cambiar: por SKU o por código de
// barras, como los lee el documento al grabar. Devuelve el artículo por el SKU normalizado de
// cada fila.
function useSettledProducts<L extends string>(rows: readonly ItemRow<L>[]): ReadonlyMap<string, Product> {
  const typed = useMemo(() => [...new Set(rows.map((row) => normalizeSku(row.sku)).filter((sku) => sku !== ''))].sort(), [rows]);
  const typedKey = typed.join('\n');
  const [settledKey, setSettledKey] = useState(typedKey);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledKey(typedKey);
    }, productLookupDelay);

    return () => {
      window.clearTimeout(timer);
    };
  }, [typedKey]);

  const settled = useMemo(() => (settledKey === '' ? [] : settledKey.split('\n')), [settledKey]);
  const results = useQueries({
    queries: settled.map((sku) => ({
      queryKey: [...productsQueryKey, 'resolve', sku],
      queryFn: ({ signal }: { signal: AbortSignal }) => resolveProduct(sku, signal).then((product) => product ?? null),
      staleTime: 60_000,
    })),
  });
  const dataKey = results.map((result) => result.dataUpdatedAt).join('|');

  return useMemo(
    () => new Map(settled.flatMap((sku, index) => {
      const product = results[index]?.data;

      return product === undefined || product === null ? [] : [[sku, product] as const];
    })),
    // results cambia de identidad en cada render; el mapa cambia cuando llega una lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settled, dataKey],
  );
}
