import { useId, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusMessageError, type StatusMessage } from '@/app/shell/statusMessages';
import { resolveProduct, type Product } from '@/features/catalog/catalogApi';
import { findLocation, normalizeCode, type Location } from '@/features/warehouses/warehousesApi';
import { ApiError } from '@/shared/api/ApiError';
import { isOutcomeUnknown, UnconfirmedSubmissionChanged } from '@/shared/api/idempotency';
import { problemMessage } from '@/shared/errors/problemMessage';
import { formatItemNumber, indexOfItem, itemNumberAt } from './itemNumbers';
import { maxDocumentItems } from './stockPostingApi';

// Documento de stock con posiciones (E3.17 y E3.18): LT10, MB120 y MB1C comparten la grilla de
// posiciones (decisión A3 del 30/11/2026; regla de diseño de pantallas, punto 5), la validación previa al envío, la marca de la
// fila con error (A5) y la traducción del rechazo del servidor, incluido el resultado
// desconocido (A4). Cada transacción declara sus columnas de ubicación: origen y destino en la
// transferencia, una sola ubicación en el ajuste y en la carga inicial.

export type ItemField<L extends string> = 'sku' | L | 'quantity';

export type ItemRow<L extends string> = { key: number } & Record<ItemField<L>, string>;

export interface ResolvedItem<L extends string> {
  product: Product;
  locations: Record<L, Location>;
  quantity: number;
}

export type ItemErrorFactory<L extends string> = (index: number, text: string, id: string, field?: ItemField<L>) => StatusMessageError;

type StockOperationsT = ReturnType<typeof useTranslation<'stockOperations'>>['t'];
type DynamicT = (key: string, options?: Record<string, unknown>) => string;

export function itemFieldsOf<L extends string>(locationFields: readonly L[]): ItemField<L>[] {
  return ['sku', ...locationFields, 'quantity'];
}

// Filas que la grilla muestra siempre, como el table control de una transacción de SAP.
export const visibleItemRows = 10;

// Una fila está completa con todos sus campos escritos; la siguiente se habilita recién entonces.
export function isCompleteRow<L extends string>(row: ItemRow<L>, fields: readonly ItemField<L>[]): boolean {
  return fields.every((field) => row[field].trim() !== '');
}

export function useStockDocument<L extends string>(locationFields: readonly L[]) {
  const { t } = useTranslation('stockOperations');
  const fields = itemFieldsOf(locationFields);
  const baseId = useId();
  const nextKey = useRef(visibleItemRows + 1);
  const emptyRow = (key: number) => Object.fromEntries([['key', key], ...fields.map((field) => [field, ''])]) as ItemRow<L>;
  const isEmptyRow = (row: ItemRow<L>) => fields.every((field) => row[field].trim() === '');
  // La grilla tiene siempre diez filas y una más cuando se completa la última, hasta el límite
  // del documento: no hay botón para agregar posiciones.
  const padded = (current: ItemRow<L>[]): ItemRow<L>[] => {
    const next = [...current];

    while (next.length < visibleItemRows) {
      next.push(emptyRow(nextKey.current++));
    }

    const last = next[next.length - 1];

    if (last !== undefined && isCompleteRow(last, fields) && next.length < maxDocumentItems) {
      next.push(emptyRow(nextKey.current++));
    }

    return next;
  };
  const [rows, setRows] = useState<ItemRow<L>[]>(() => Array.from({ length: visibleItemRows }, (_, index) => emptyRow(index + 1)));
  const [invalidRow, setInvalidRow] = useState<number>();
  const latestRows = useRef(rows);

  useLayoutEffect(() => {
    latestRows.current = rows;
  });

  const cellId = (key: number, field: ItemField<L>) => `${baseId}-${String(key)}-${field}`;

  const replaceRows = (next: ItemRow<L>[]) => {
    latestRows.current = next;
    setRows(next);
  };

  // Error de una posición: la fila queda marcada, el foco va al campo y el mensaje la nombra.
  const itemError: ItemErrorFactory<L> = (index, text, id, field = 'sku') => {
    const row = latestRows.current[index];

    setInvalidRow(index);

    if (row !== undefined) {
      window.setTimeout(() => {
        focusElement(cellId(row.key, field));
      }, 0);
    }

    // Algunos textos del servidor ya nombran la posición ("La posición 0020 transfiere…").
    const item = formatItemNumber(itemNumberAt(index));
    const named = text.toLowerCase().includes(`posición ${item}`);

    return new StatusMessageError({ type: 'E', text: named ? text : t('messages.itemPrefix', { item, text }), id });
  };

  // Posiciones a contabilizar: las filas vacías (una posición se quita vaciando sus campos) no
  // cuentan y se quitan antes de numerar, para que la posición del mensaje sea la de la grilla.
  // Cada fila tiene todos sus campos y una cantidad entera mayor que cero.
  const takeFilledRows = (): ItemRow<L>[] => {
    const filled = latestRows.current.filter((row) => !isEmptyRow(row));

    if (filled.length === 0) {
      throw new StatusMessageError({ type: 'E', text: t('messages.noItems'), id: 'REQUIRED_FIELDS_MISSING' });
    }

    if (latestRows.current.slice(0, filled.length).some((row) => isEmptyRow(row))) {
      replaceRows(padded(filled));
    }

    filled.forEach((row, index) => {
      const missing = fields.find((field) => row[field].trim() === '');

      if (missing !== undefined) {
        throw itemError(index, t('messages.fieldRequired', { field: (t as unknown as DynamicT)(`fields.${missing}`) }), 'REQUIRED_FIELDS_MISSING', missing);
      }

      const text = row.quantity.trim();
      const quantity = Number(text);

      if (!/^\d+$/.test(text) || quantity < 1 || !Number.isSafeInteger(quantity)) {
        throw itemError(index, t('messages.quantityInvalid'), 'INTEGER_EXPECTED', 'quantity');
      }
    });

    return filled;
  };

  // Lee artículos y ubicaciones de las posiciones (la API recibe ids) y deja en la tabla el SKU
  // y el código normalizados, como los muestra el resumen: el artículo leído por código de
  // barras queda con su SKU.
  const resolve = async (warehouseId: number, filled: readonly ItemRow<L>[]): Promise<ResolvedItem<L>[]> => {
    const resolved = await resolveItems(warehouseId, filled, locationFields, itemError, t);

    replaceRows(
      padded(filled.map((row, index) => {
        const item = resolved[index];

        if (item === undefined) {
          return row;
        }

        return { ...row, sku: item.product.sku, ...Object.fromEntries(locationFields.map((field) => [field, item.locations[field].code])) };
      })),
    );

    return resolved;
  };

  const reset = () => {
    setInvalidRow(undefined);
    replaceRows(padded([]));
  };

  const changeRow = (key: number, field: ItemField<L>, value: string) => {
    setRows((current) => padded(current.map((row) => (row.key === key ? { ...row, [field]: value } : row))));
    setInvalidRow(undefined);
  };

  return {
    rows,
    dirty: rows.some((row) => !isEmptyRow(row)),
    itemError,
    takeFilledRows,
    resolve,
    reset,
    grid: { rows, invalidRow, locationFields, cellId, onChange: changeRow },
  };
}

// Confirmación con promesa dentro de onSave: Grabar abre el resumen y espera la respuesta.
export function useSummaryConfirmation<S>() {
  const [summary, setSummary] = useState<S>();
  const resolveConfirm = useRef<(confirmed: boolean) => void>(undefined);

  const confirm = (pending: S) =>
    new Promise<boolean>((resolve) => {
      resolveConfirm.current = resolve;
      setSummary(pending);
    });

  const close = (confirmed: boolean) => {
    setSummary(undefined);
    resolveConfirm.current?.(confirmed);
    resolveConfirm.current = undefined;
  };

  return { summary, confirm, close };
}

function focusElement(id: string) {
  document.getElementById(id)?.focus();
}

// Cada código distinto se lee una sola vez. Los controles del servidor (stock, bloqueos,
// capacidad) quedan para el envío; cada transacción agrega los que se deciden con lo leído.
async function resolveItems<L extends string>(
  warehouseId: number,
  rows: readonly ItemRow<L>[],
  locationFields: readonly L[],
  itemError: ItemErrorFactory<L>,
  t: StockOperationsT,
): Promise<ResolvedItem<L>[]> {
  const skus = [...new Set(rows.map((row) => row.sku.trim()))];
  const codes = [...new Set(rows.flatMap((row) => locationFields.map((field) => normalizeCode(row[field]))))];
  const [products, locations] = await Promise.all([
    Promise.all(skus.map(async (sku) => [sku, await resolveProduct(sku)] as const)),
    Promise.all(codes.map(async (code) => [code, await findLocation(warehouseId, code)] as const)),
  ]);
  const productOf = new Map(products);
  const locationOf = new Map(locations);

  return rows.map((row, index) => {
    const product = productOf.get(row.sku.trim());

    if (product === undefined) {
      throw itemError(index, t('messages.productNotFound', { sku: row.sku.trim().toUpperCase() }), 'PRODUCT_NOT_FOUND', 'sku');
    }

    const found = locationFields.map((field) => {
      const code = normalizeCode(row[field]);
      const location = locationOf.get(code);

      if (location === undefined) {
        throw itemError(index, t('messages.locationNotFound', { code }), 'LOCATION_NOT_FOUND', field);
      }

      return [field, location] as const;
    });

    return { product, locations: Object.fromEntries(found) as Record<L, Location>, quantity: Number(row.quantity.trim()) };
  });
}

// Traduce el rechazo del envío a un mensaje de la barra de estado. Un error de una posición
// (context.item o un 422 de items.N) marca su fila; el resultado desconocido y la clave en
// proceso explican qué hacer sin duplicar el documento (decisión A4 del 30/11/2026).
// serverLocationFields: columna de la tabla para cada campo de ubicación del cuerpo.
export function postingError<L extends string>(
  error: unknown,
  itemError: ItemErrorFactory<L>,
  t: StockOperationsT,
  serverLocationFields: Readonly<Record<string, L>>,
): unknown {
  if (error instanceof UnconfirmedSubmissionChanged) {
    return new StatusMessageError({ type: 'E', text: t('messages.locked'), id: 'POSTING_RESULT_UNKNOWN' });
  }

  if (!(error instanceof ApiError)) {
    return error;
  }

  if (isOutcomeUnknown(error)) {
    const message: StatusMessage =
      error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS'
        ? { type: 'E', text: t('messages.inProgress'), id: error.code }
        : { type: 'E', text: t('messages.resultUnknown'), id: 'POSTING_RESULT_UNKNOWN' };

    return new StatusMessageError(message);
  }

  if (error.code === 'IDEMPOTENCY_KEY_REUSED') {
    return new StatusMessageError({ type: 'E', text: t('messages.keyReused'), id: error.code });
  }

  if (error.code === 'VALIDATION_FAILED') {
    const itemEntry = Object.entries(error.fieldErrors).find(([key]) => /^items\.\d+/.test(key));

    if (itemEntry !== undefined) {
      const [key, messages] = itemEntry;
      const [, index = '0', field = ''] = /^items\.(\d+)(?:\.(\w+))?/.exec(key) ?? [];
      const column: ItemField<L> = field === 'quantity' ? 'quantity' : (serverLocationFields[field] ?? 'sku');

      return itemError(Number(index), messages[0] ?? problemMessage(error), error.code, column);
    }

    return error;
  }

  const index = indexOfItem(error.context?.['item']);

  if (index !== undefined) {
    return itemError(index, problemMessage(error), error.code);
  }

  return error;
}
