import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Product } from '@/features/catalog/catalogApi';
import { formatNumber } from '@/shared/format/format';
import { formatItemNumber, itemNumberAt } from './itemNumbers';

const cellClass = 'border-b border-border px-2 py-1 text-start align-middle';

export interface SummaryItem {
  product: Product;
  // Códigos de las ubicaciones de la posición, en el orden de las columnas del resumen.
  locations: readonly string[];
  quantity: number;
  // Disponible informativo (en el origen de una salida); el servidor lo vuelve a controlar.
  available?: number;
  // Textos de las columnas propias de la transacción (extraHeaders), en su orden.
  extra?: readonly string[];
}

interface StockSummaryTableProps {
  items: readonly SummaryItem[];
  locationHeaders: readonly string[];
  availableHeader?: string | undefined;
  // Columnas propias de la transacción, al final (el motivo y las notas de un bloqueo).
  extraHeaders?: readonly string[];
  unitCode: (product: Product) => string;
}

// Resumen previo a contabilizar: cada posición con sus ubicaciones y, si corresponde, el
// disponible, marcado en rojo cuando no alcanza.
export function StockSummaryTable({ items, locationHeaders, availableHeader, extraHeaders = [], unitCode }: StockSummaryTableProps): ReactNode {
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
          {extraHeaders.map((header) => (
            <th key={header} scope="col" className={cellClass}>
              {header}
            </th>
          ))}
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
            {(item.extra ?? []).map((text, column) => (
              <td key={`extra-${String(column)}`} className={cellClass}>
                {text}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
