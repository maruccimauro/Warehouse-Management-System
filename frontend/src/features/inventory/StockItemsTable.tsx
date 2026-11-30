import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useStatusBar } from '@/app/shell/statusMessages';
import type { Product } from '@/features/catalog/catalogApi';
import { ProductField } from '@/features/catalog/CatalogFields';
import { LocationField } from '@/features/warehouses/warehouseFields';
import { formatNumber } from '@/shared/format/format';
import { Button } from '@/shared/ui/Button';
import { maxDocumentItems } from './stockPostingApi';
import type { ItemField, ItemRow } from './useStockDocument';
import { formatItemNumber, itemNumberAt } from './itemNumbers';

type DynamicT = (key: string, options?: Record<string, unknown>) => string;

interface StockItemsTableProps<L extends string> {
  baseId: string;
  rows: readonly ItemRow<L>[];
  invalidRow: number | undefined;
  locationFields: readonly L[];
  locked: boolean;
  // Indicación debajo de la tabla, ya traducida (qué identifica una fila en esta transacción).
  hint: string;
  cellId: (key: number, field: ItemField<L>) => string;
  onChange: (key: number, field: ItemField<L>, value: string) => void;
  onRemove: (key: number) => void;
  onAdd: () => void;
}

const cellClass = 'border-b border-border px-2 py-1 text-start align-middle';

// Tabla de posiciones de un documento de stock: una fila por posición, con F4 en artículo y
// ubicaciones. Cada control se nombra con su columna y su posición, y F1 abre la ayuda de la
// columna (data-help-field con el nombre del campo de la transacción).
export function StockItemsTable<L extends string>({
  baseId,
  rows,
  invalidRow,
  locationFields,
  locked,
  hint,
  cellId,
  onChange,
  onRemove,
  onAdd,
}: StockItemsTableProps<L>) {
  const { t } = useTranslation('stockOperations');
  const label = t as unknown as DynamicT;
  const { show } = useStatusBar();
  const fields: ItemField<L>[] = ['sku', ...locationFields, 'quantity'];
  const headerId = (field: string) => `${baseId}-column-${field}`;
  const rowLabelId = (key: number) => `${baseId}-row-${String(key)}`;
  const full = rows.length >= maxDocumentItems;

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="bg-toolbar text-xs text-ink-muted">
            <tr>
              <th scope="col" id={headerId('item')} className={`${cellClass} w-12`}>
                {t('fields.item')}
              </th>
              {fields.map((field) => (
                <th key={field} scope="col" id={headerId(field)} className={cellClass}>
                  {label(`fields.${field}`)}
                </th>
              ))}
              <th scope="col" className={`${cellClass} w-16`}>
                <span className="sr-only">{t('items.removeShort')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const invalid = invalidRow === index;
              const labelledBy = (field: ItemField<L>) => `${headerId(field)} ${rowLabelId(row.key)}`;

              return (
                <tr key={row.key} className={invalid ? 'bg-error-soft' : undefined} aria-invalid={invalid || undefined}>
                  <th scope="row" id={rowLabelId(row.key)} className={`${cellClass} font-mono font-medium`}>
                    {formatItemNumber(itemNumberAt(index))}
                  </th>
                  <td className={cellClass} data-help-field="sku">
                    <ProductField
                      id={cellId(row.key, 'sku')}
                      value={row.sku}
                      aria-labelledby={labelledBy('sku')}
                      aria-invalid={invalid}
                      disabled={locked}
                      onChange={(value) => {
                        onChange(row.key, 'sku', value);
                      }}
                      onMessage={show}
                    />
                  </td>
                  {locationFields.map((field) => (
                    <td key={field} className={cellClass} data-help-field={field}>
                      <LocationField
                        id={cellId(row.key, field)}
                        value={row[field]}
                        aria-labelledby={labelledBy(field)}
                        aria-invalid={invalid}
                        disabled={locked}
                        onChange={(value) => {
                          onChange(row.key, field, value);
                        }}
                        onMessage={show}
                      />
                    </td>
                  ))}
                  <td className={cellClass} data-help-field="quantity">
                    <input
                      id={cellId(row.key, 'quantity')}
                      className="field-input w-28 text-end"
                      inputMode="numeric"
                      autoComplete="off"
                      aria-labelledby={labelledBy('quantity')}
                      aria-invalid={invalid || undefined}
                      readOnly={locked}
                      value={row.quantity}
                      onChange={(event) => {
                        onChange(row.key, 'quantity', event.target.value);
                      }}
                    />
                  </td>
                  <td className={cellClass}>
                    <Button
                      variant="ghost"
                      aria-label={t('items.remove', { item: formatItemNumber(itemNumberAt(index)) })}
                      disabled={locked}
                      onClick={() => {
                        onRemove(row.key);
                      }}
                    >
                      {t('items.removeShort')}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onAdd} disabled={locked || full}>
          {t('items.add')}
        </Button>
        <span className="text-xs text-ink-muted">{full ? t('items.limit', { max: maxDocumentItems }) : hint}</span>
      </div>
    </>
  );
}

export interface SummaryItem {
  product: Product;
  // Códigos de las ubicaciones de la posición, en el orden de las columnas del resumen.
  locations: readonly string[];
  quantity: number;
  // Disponible informativo (en el origen de una salida); el servidor lo vuelve a controlar.
  available?: number;
}

interface StockSummaryTableProps {
  items: readonly SummaryItem[];
  locationHeaders: readonly string[];
  availableHeader?: string | undefined;
  unitCode: (product: Product) => string;
}

// Resumen previo a contabilizar: cada posición con sus ubicaciones y, si corresponde, el
// disponible, marcado en rojo cuando no alcanza.
export function StockSummaryTable({ items, locationHeaders, availableHeader, unitCode }: StockSummaryTableProps): ReactNode {
  const { t } = useTranslation('stockOperations');

  return (
    <table className="w-full border-collapse text-sm">
      <thead className="bg-toolbar text-xs text-ink-muted">
        <tr>
          <th scope="col" className={cellClass}>{t('summary.item')}</th>
          <th scope="col" className={cellClass}>{t('summary.product')}</th>
          {locationHeaders.map((header) => (
            <th key={header} scope="col" className={cellClass}>
              {header}
            </th>
          ))}
          <th scope="col" className={`${cellClass} text-end`}>{t('summary.quantity')}</th>
          {availableHeader !== undefined && (
            <th scope="col" className={`${cellClass} text-end`}>
              {availableHeader}
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={index}>
            <td className={`${cellClass} font-mono`}>{formatItemNumber(itemNumberAt(index))}</td>
            <td className={cellClass}>
              <span className="font-mono">{item.product.sku}</span> {item.product.name}
            </td>
            {item.locations.map((code, column) => (
              <td key={column} className={`${cellClass} font-mono`}>
                {code}
              </td>
            ))}
            <td className={`${cellClass} text-end`}>
              {formatNumber(item.quantity)} {unitCode(item.product)}
            </td>
            {availableHeader !== undefined && (
              <td className={`${cellClass} text-end ${(item.available ?? 0) < item.quantity ? 'text-error' : ''}`}>
                {formatNumber(item.available ?? 0)} {unitCode(item.product)}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
