import { useQueryClient } from '@tanstack/react-query';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { StatusMessageError, useStatusBar, type StatusMessage } from '@/app/shell/statusMessages';
import { SaveCancelled, useTransactionForm } from '@/app/shell/useTransactionForm';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import { resolveProduct, type Product } from '@/features/catalog/catalogApi';
import { ProductField } from '@/features/catalog/CatalogFields';
import { useUnits } from '@/features/catalog/catalogQueries';
import { LocationField, WarehouseScopeProvider } from '@/features/warehouses/LocationFields';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { useZones } from '@/features/warehouses/warehouseQueries';
import { WarehouseField } from '@/features/warehouses/WarehouseField';
import { findLocation, normalizeCode, type Location } from '@/features/warehouses/warehousesApi';
import { ApiError } from '@/shared/api/ApiError';
import { isOutcomeUnknown, UnconfirmedSubmissionChanged, useIdempotentDocument } from '@/shared/api/idempotency';
import { problemMessage } from '@/shared/errors/problemMessage';
import { formatNumber } from '@/shared/format/format';
import { Button } from '@/shared/ui/Button';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { required, textRule } from '@/shared/ui/form/fieldRules';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { ledgerQueryKey } from './movementApi';
import { stocksQueryKey } from './stockApi';
import {
  fetchStocksOf,
  maxDocumentItems,
  notesMaxLength,
  stockPairKey,
  transferStock,
  type TransferInput,
} from './stockPostingApi';

// LT10: transferencia de stock entre ubicaciones de un depósito (E3.17), como LT10 y MIGO 311
// de SAP: un documento con varias posiciones (decisión A3 del 30/11/2026), Grabar muestra el
// resumen y Contabilizar lo registra (A1 y A2). El documento es todo o nada: una posición que
// no se puede mover rechaza todas, y el error nombra la posición y la marca en la tabla (A5).

const itemFields = ['sku', 'fromLocation', 'toLocation', 'quantity'] as const;
type ItemField = (typeof itemFields)[number];
const locationFields = ['fromLocation', 'toLocation'] as const;

interface ItemRow {
  key: number;
  sku: string;
  fromLocation: string;
  toLocation: string;
  quantity: string;
}

interface ResolvedItem {
  product: Product;
  from: Location;
  to: Location;
  quantity: number;
}

interface Summary {
  warehouse: string;
  items: (ResolvedItem & { available: number })[];
}

const emptyRow = (key: number): ItemRow => ({ key, sku: '', fromLocation: '', toLocation: '', quantity: '' });
const isEmptyRow = (row: ItemRow) => itemFields.every((field) => row[field].trim() === '');

const schema = z.object({ warehouse: required(), notes: textRule(notesMaxLength) });

type HeaderValues = z.input<typeof schema>;

export function TransferStockTransaction() {
  const { t } = useTranslation('stockOperations');
  const { t: tWarehouses } = useTranslation('warehouses');
  const user = useAuthenticatedUser();
  const queryClient = useQueryClient();
  const defaultWarehouse = useDefaultWarehouse();
  const units = useUnits();
  const submission = useIdempotentDocument();
  const baseId = useId();
  const nextKey = useRef(2);
  const [rows, setRows] = useState<ItemRow[]>(() => [emptyRow(1)]);
  const [invalidRow, setInvalidRow] = useState<number>();
  const [summary, setSummary] = useState<Summary>();
  const resolveConfirm = useRef<(confirmed: boolean) => void>(undefined);
  const latestRows = useRef(rows);

  useLayoutEffect(() => {
    latestRows.current = rows;
  });

  const cellId = (key: number, field: ItemField) => `${baseId}-${String(key)}-${field}`;
  const unitCode = (product: Product) => units.data?.find((unit) => unit.id === product.base_uom_id)?.code ?? '';

  const defaultValues = useMemo((): HeaderValues => ({ warehouse: defaultWarehouse ?? '', notes: '' }), [defaultWarehouse]);

  const confirm = (pending: Summary) =>
    new Promise<boolean>((resolve) => {
      resolveConfirm.current = resolve;
      setSummary(pending);
    });

  const closeConfirm = (confirmed: boolean) => {
    setSummary(undefined);
    resolveConfirm.current?.(confirmed);
    resolveConfirm.current = undefined;
  };

  // Error de una posición: la fila queda marcada, el foco va al campo y el mensaje la nombra.
  const itemError = (index: number, text: string, id: string, field: ItemField = 'sku'): StatusMessageError => {
    const row = latestRows.current[index];

    setInvalidRow(index);

    if (row !== undefined) {
      window.setTimeout(() => {
        focusElement(cellId(row.key, field));
      }, 0);
    }

    // Algunos textos del servidor ya nombran la posición ("La posición 2 transfiere…").
    const named = text.toLowerCase().includes(`posición ${String(index + 1)}`);

    return new StatusMessageError({ type: 'E', text: named ? text : t('messages.itemPrefix', { item: index + 1, text }), id });
  };

  const { Form, Section, Field, values } = useTransactionForm({
    schema,
    defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('messages.posted', { number: '' }),
    saveFailedMessage: t('transfer.failed'),
    dirty: rows.some((row) => !isEmptyRow(row)),
    valuesAfterSave: (saved) => ({ ...saved, notes: '' }),
    serverFields: { warehouse_id: 'warehouse' },
    onSave: async (data) => {
      const warehouseCode = normalizeCode(data.warehouse);
      const warehouse = user.warehouses.find((candidate) => candidate.code === warehouseCode);

      if (warehouse === undefined) {
        throw new StatusMessageError({ type: 'E', text: tWarehouses('searchHelp.notAssigned', { code: warehouseCode }), id: 'WAREHOUSE_NOT_ASSIGNED' });
      }

      // Las filas vacías no cuentan; se quitan antes de numerar, para que la posición del
      // mensaje sea la de la tabla.
      const filled = latestRows.current.filter((row) => !isEmptyRow(row));

      if (filled.length === 0) {
        setRows([emptyRow(nextKey.current++)]);
        throw new StatusMessageError({ type: 'E', text: t('messages.noItems'), id: 'REQUIRED_FIELDS_MISSING' });
      }

      if (filled.length !== latestRows.current.length) {
        latestRows.current = filled;
        setRows(filled);
      }

      filled.forEach((row, index) => {
        const missing = itemFields.find((field) => row[field].trim() === '');

        if (missing !== undefined) {
          throw itemError(index, t('messages.fieldRequired', { field: t(`fields.${missing}`) }), 'REQUIRED_FIELDS_MISSING', missing);
        }

        const quantity = Number(row.quantity.trim());

        if (!/^\d+$/.test(row.quantity.trim()) || quantity < 1 || !Number.isSafeInteger(quantity)) {
          throw itemError(index, t('messages.quantityInvalid'), 'INTEGER_EXPECTED', 'quantity');
        }
      });

      const resolved = await resolveItems(warehouse.id, filled, itemError, t);

      // El artículo leído por código de barras queda con su SKU, como lo muestra el resumen.
      const normalized = filled.map((row, index) => ({
        ...row,
        sku: resolved[index]?.product.sku ?? row.sku,
        fromLocation: resolved[index]?.from.code ?? row.fromLocation,
        toLocation: resolved[index]?.to.code ?? row.toLocation,
      }));

      latestRows.current = normalized;
      setRows(normalized);

      const stocks = await fetchStocksOf(
        warehouse.id,
        resolved.map((item) => ({ productId: item.product.id, locationId: item.from.id })),
      );

      const confirmed = await confirm({
        warehouse: warehouse.code,
        items: resolved.map((item) => ({
          ...item,
          available: stocks.get(stockPairKey(item.product.id, item.from.id))?.quantity_available ?? 0,
        })),
      });

      if (!confirmed) {
        throw new SaveCancelled({ type: 'I', text: t('transfer.cancelled') });
      }

      const notes = data.notes.trim();
      const body: TransferInput = {
        warehouse_id: warehouse.id,
        ...(notes === '' ? {} : { notes }),
        items: resolved.map((item) => ({
          product_id: item.product.id,
          from_location_id: item.from.id,
          to_location_id: item.to.id,
          quantity: item.quantity,
        })),
      };

      const operation = await submission.send(body, (key) => transferStock(body, key)).catch((error: unknown) => {
        throw postingError(error, itemError, t);
      });

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
      setInvalidRow(undefined);
      setRows([emptyRow(nextKey.current++)]);

      return t('messages.posted', { number: operation.number });
    },
  });

  const warehouse = user.warehouses.find((candidate) => candidate.code === normalizeCode(values.warehouse));
  const zones = useZones(warehouse?.id);
  const locked = submission.unconfirmed;

  const changeRow = (key: number, field: ItemField, value: string) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
    setInvalidRow(undefined);
  };

  const addRow = () => {
    const key = nextKey.current++;

    setRows((current) => [...current, emptyRow(key)]);
    window.setTimeout(() => {
      focusElement(cellId(key, 'sku'));
    }, 0);
  };

  const removeRow = (key: number) => {
    setRows((current) => {
      const remaining = current.filter((row) => row.key !== key);

      return remaining.length === 0 ? [emptyRow(nextKey.current++)] : remaining;
    });
    setInvalidRow(undefined);
  };

  return (
    <WarehouseScopeProvider scope={{ warehouseId: warehouse?.id, zones: zones.data ?? [], zonesLoading: zones.isFetching }}>
      <div className="grid gap-3">
        <Form>
          <Section name="header">
            <Field name="warehouse" as={WarehouseField} required readOnly={locked} />
            <Field name="notes" rows={2} readOnly={locked} />
          </Section>
          <Section name="items">
            <ItemsTable
              baseId={baseId}
              rows={rows}
              invalidRow={invalidRow}
              locked={locked}
              cellId={cellId}
              onChange={changeRow}
              onRemove={removeRow}
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={addRow} disabled={locked || rows.length >= maxDocumentItems}>
                {t('items.add')}
              </Button>
              <span className="text-xs text-ink-muted">
                {rows.length >= maxDocumentItems ? t('items.limit', { max: maxDocumentItems }) : t('items.hint')}
              </span>
            </div>
          </Section>
        </Form>
        {locked && <InfoNotice live>{t('messages.locked')}</InfoNotice>}
      </div>

      <ConfirmDialog
        open={summary !== undefined}
        size="wide"
        title={t('transfer.confirmTitle')}
        message={summary === undefined ? '' : t('transfer.confirm', { count: summary.items.length, warehouse: summary.warehouse })}
        confirmLabel={t('confirm.post')}
        cancelLabel={t('confirm.cancel')}
        onConfirm={() => {
          closeConfirm(true);
        }}
        onCancel={() => {
          closeConfirm(false);
        }}
      >
        {summary !== undefined && <TransferSummary items={summary.items} unitCode={unitCode} />}
      </ConfirmDialog>
    </WarehouseScopeProvider>
  );
}

function focusElement(id: string) {
  document.getElementById(id)?.focus();
}

type ItemErrorFactory = (index: number, text: string, id: string, field?: ItemField) => StatusMessageError;
type StockOperationsT = ReturnType<typeof useTranslation<'stockOperations'>>['t'];

// Lee artículos y ubicaciones de las posiciones: la API recibe ids. Cada código distinto se
// lee una sola vez. Los controles del servidor (stock, bloqueos, capacidad) quedan para el
// envío; acá solo lo que se decide con lo leído, con el mismo código que usaría el servidor.
async function resolveItems(warehouseId: number, rows: readonly ItemRow[], itemError: ItemErrorFactory, t: StockOperationsT): Promise<ResolvedItem[]> {
  const skus = [...new Set(rows.map((row) => row.sku.trim()))];
  const codes = [...new Set(rows.flatMap((row) => [normalizeCode(row.fromLocation), normalizeCode(row.toLocation)]))];
  const [products, locations] = await Promise.all([
    Promise.all(skus.map(async (sku) => [sku, await resolveProduct(sku)] as const)),
    Promise.all(codes.map(async (code) => [code, await findLocation(warehouseId, code)] as const)),
  ]);
  const productOf = new Map(products);
  const locationOf = new Map(locations);

  return rows.map((row, index) => {
    const product = productOf.get(row.sku.trim());
    const from = locationOf.get(normalizeCode(row.fromLocation));
    const to = locationOf.get(normalizeCode(row.toLocation));

    if (product === undefined) {
      throw itemError(index, t('messages.productNotFound', { sku: row.sku.trim().toUpperCase() }), 'PRODUCT_NOT_FOUND', 'sku');
    }

    if (from === undefined) {
      throw itemError(index, t('messages.locationNotFound', { code: normalizeCode(row.fromLocation) }), 'LOCATION_NOT_FOUND', 'fromLocation');
    }

    if (to === undefined) {
      throw itemError(index, t('messages.locationNotFound', { code: normalizeCode(row.toLocation) }), 'LOCATION_NOT_FOUND', 'toLocation');
    }

    if (from.id === to.id) {
      throw itemError(index, t('messages.sameLocation', { location: from.code }), 'SAME_SOURCE_AND_DESTINATION', 'toLocation');
    }

    if (to.is_system) {
      throw itemError(index, t('messages.systemLocation', { location: to.code }), 'SYSTEM_LOCATION_NOT_ALLOWED', 'toLocation');
    }

    return { product, from, to, quantity: Number(row.quantity.trim()) };
  });
}

const serverItemFields: Readonly<Record<string, ItemField>> = {
  product_id: 'sku',
  from_location_id: 'fromLocation',
  to_location_id: 'toLocation',
  quantity: 'quantity',
};

// Traduce el rechazo del envío a un mensaje de la barra de estado. Un error de una posición
// (context.item o un 422 de items.N) marca su fila; el resultado desconocido y la clave en
// proceso explican qué hacer sin duplicar el documento (decisión A4 del 30/11/2026).
function postingError(error: unknown, itemError: ItemErrorFactory, t: StockOperationsT): unknown {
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

      return itemError(Number(index), messages[0] ?? problemMessage(error), error.code, serverItemFields[field] ?? 'sku');
    }

    return error;
  }

  const item = error.context?.['item'];

  if (typeof item === 'number' && Number.isInteger(item) && item >= 1) {
    return itemError(item - 1, problemMessage(error), error.code);
  }

  return error;
}

interface ItemsTableProps {
  baseId: string;
  rows: readonly ItemRow[];
  invalidRow: number | undefined;
  locked: boolean;
  cellId: (key: number, field: ItemField) => string;
  onChange: (key: number, field: ItemField, value: string) => void;
  onRemove: (key: number) => void;
}

const cellClass = 'border-b border-border px-2 py-1 text-start align-middle';

// Tabla de posiciones: una fila por posición, con F4 en artículo y ubicaciones. Cada control
// se nombra con su columna y su posición, y F1 abre la ayuda de la columna.
function ItemsTable({ baseId, rows, invalidRow, locked, cellId, onChange, onRemove }: ItemsTableProps) {
  const { t } = useTranslation('stockOperations');
  const { show } = useStatusBar();
  const headerId = (field: string) => `${baseId}-column-${field}`;
  const rowLabelId = (key: number) => `${baseId}-row-${String(key)}`;

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead className="bg-toolbar text-xs text-ink-muted">
          <tr>
            <th scope="col" id={headerId('item')} className={`${cellClass} w-12`}>
              {t('fields.item')}
            </th>
            {itemFields.map((field) => (
              <th key={field} scope="col" id={headerId(field)} className={cellClass}>
                {t(`fields.${field}`)}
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
            const labelledBy = (field: ItemField) => `${headerId(field)} ${rowLabelId(row.key)}`;

            return (
              <tr key={row.key} className={invalid ? 'bg-error-soft' : undefined} aria-invalid={invalid || undefined}>
                <th scope="row" id={rowLabelId(row.key)} className={`${cellClass} font-mono font-medium`}>
                  {index + 1}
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
                    aria-label={t('items.remove', { item: index + 1 })}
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
  );
}

// Resumen previo a contabilizar: cada posición con el disponible en el origen, que es
// informativo; el servidor lo vuelve a controlar al registrar.
function TransferSummary({ items, unitCode }: { items: Summary['items']; unitCode: (product: Product) => string }) {
  const { t } = useTranslation('stockOperations');

  return (
    <table className="w-full border-collapse text-sm">
      <thead className="bg-toolbar text-xs text-ink-muted">
        <tr>
          <th scope="col" className={cellClass}>{t('summary.item')}</th>
          <th scope="col" className={cellClass}>{t('summary.product')}</th>
          <th scope="col" className={cellClass}>{t('summary.fromLocation')}</th>
          <th scope="col" className={cellClass}>{t('summary.toLocation')}</th>
          <th scope="col" className={`${cellClass} text-end`}>{t('summary.quantity')}</th>
          <th scope="col" className={`${cellClass} text-end`}>{t('summary.available')}</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item, index) => (
          <tr key={index}>
            <td className={`${cellClass} font-mono`}>{index + 1}</td>
            <td className={cellClass}>
              <span className="font-mono">{item.product.sku}</span> {item.product.name}
            </td>
            <td className={`${cellClass} font-mono`}>{item.from.code}</td>
            <td className={`${cellClass} font-mono`}>{item.to.code}</td>
            <td className={`${cellClass} text-end`}>
              {formatNumber(item.quantity)} {unitCode(item.product)}
            </td>
            <td className={`${cellClass} text-end ${item.available < item.quantity ? 'text-error' : ''}`}>
              {formatNumber(item.available)} {unitCode(item.product)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
