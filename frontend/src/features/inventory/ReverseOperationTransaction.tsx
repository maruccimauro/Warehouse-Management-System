import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import { errorMessage, StatusMessageError, useStatusBar } from '@/app/shell/statusMessages';
import { useInitialScreenFlow } from '@/app/shell/useInitialScreenFlow';
import { SaveCancelled, useTransactionForm } from '@/app/shell/useTransactionForm';
import { productsQueryKey, resolveProduct } from '@/features/catalog/catalogApi';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { useUnits } from '@/features/catalog/catalogQueries';
import { locationField } from '@/features/warehouses/warehouseFieldDefinitions';
import { ApiError } from '@/shared/api/ApiError';
import { useIdempotentDocument } from '@/shared/api/idempotency';
import { problemMessage } from '@/shared/errors/problemMessage';
import { useFieldColumns, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { formatNumber } from '@/shared/format/format';
import { ApplicationToolbar, type ApplicationAction } from '@/shared/ui/ApplicationToolbar';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { requiredText } from '@/shared/ui/form/fieldRules';
import { FormSection } from '@/shared/ui/form/FormSection';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { itemField, netField, originalField, reversedField, reverseQuantityField } from './inventoryFieldDefinitions';
import { formatItemNumber } from './itemNumbers';
import { fetchOperation, findOperationId, ledgerLinkParams, ledgerQueryKey, normalizeOperationNumber, operationTypes, type Operation } from './movementApi';
import { OperationInitialScreen } from './OperationInitialScreen';
import { hasReversibleBalance, reversalPositions, type ReversalPosition } from './reversalPositions';
import { stocksQueryKey } from './stockApi';
import { EntryCell } from './StockItemsGrid';
import { notesMaxLength, reverseOperation, type ReversalInput } from './stockPostingApi';
import { postingError, useSummaryConfirmation } from './useStockDocument';

// MBST: revertir operación (E3.20, ADR-013, DM-15). Pantalla inicial con el número de operación
// (F8) y pantalla de trabajo con una fila por posición de la operación original: original,
// revertido, saldo y la cantidad a revertir, que es lo único que se edita (regla de diseño de
// pantallas, punto 5, con la excepción acordada el 30/11/2026: las filas son las de la
// operación, sin F4 ni filas nuevas). Como la reversión por posición y cantidad de SAP (MBST
// y las clases de anulación 102, 552, 562), la reversión es otro documento: el original no
// cambia y muestra cuánto se revirtió. Una fila sin cantidad no se revierte; si ninguna tiene
// cantidad, Grabar avisa y no envía nada (decisión A8 del usuario del 30/11/2026). Revertir
// saldo completo completa cada fila con su saldo. Todo o nada: si una posición no se puede
// revertir, no se revierte ninguna y el error la nombra y la marca.

type DynamicT = (key: string, options?: Record<string, unknown>) => string;

const schema = z.object({ reason: requiredText(notesMaxLength) });

interface SummaryRow {
  position: ReversalPosition;
  quantity: number;
}

export function ReverseOperationTransaction() {
  const { t } = useTranslation('stockOperations');
  const { t: tLedger } = useTranslation('ledger');
  const { show } = useStatusBar();
  const [searchParams, setSearchParams] = useSearchParams();
  const flow = useInitialScreenFlow((operation: Operation) => operation.number);

  const load = async (typed: string) => {
    const number = normalizeOperationNumber(typed);

    try {
      const id = /^\d{1,18}$/.test(number) ? await findOperationId(number) : undefined;

      if (id === undefined) {
        show({ type: 'E', text: tLedger('operation.notFound', { number: typed.trim() }), id: 'OPERATION_NOT_FOUND' });

        return;
      }

      const operation = await fetchOperation(id);

      // El cliente sabe antes del envío si la operación se revierte desde el libro: una de un
      // documento (recepción, picking) o una reversión no entra a la pantalla de trabajo.
      if (!operation.reversible_from_ledger) {
        show({ type: 'E', text: t('reversal.notReversible', { number: operation.number }), id: 'OPERATION_NOT_REVERSIBLE' });

        return;
      }

      if (!hasReversibleBalance(reversalPositions(operation))) {
        show({ type: 'E', text: t('reversal.fullyReversed', { number: operation.number }), id: 'OPERATION_FULLY_REVERSED' });

        return;
      }

      flow.open(operation);
    } catch (error) {
      show(errorMessage(error, tLedger('operation.loadFailed')));
    }
  };

  // Abierta desde Visualizar operación (MB03): lee la operación sin esperar F8 y quita el
  // parámetro para que F3 vuelva a una pantalla inicial normal.
  const linked = searchParams.get(ledgerLinkParams.operation);

  useEffect(() => {
    if (linked !== null) {
      setSearchParams({}, { replace: true });
      void load(linked);
    }
    // Solo al llegar un enlace nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);

  if (flow.target === undefined) {
    return (
      <OperationInitialScreen
        title={t('reversal.initial')}
        initial={flow.last ?? linked ?? ''}
        onContinue={(number) => {
          void load(number);
        }}
      />
    );
  }

  return <ReversalWork operation={flow.target} onBack={flow.close} />;
}

function ReversalWork({ operation, onBack }: { operation: Operation; onBack: () => void }) {
  const { t } = useTranslation('stockOperations');
  const { t: tLedger } = useTranslation('ledger');
  const label = t as unknown as DynamicT;
  const { show } = useStatusBar();
  const queryClient = useQueryClient();
  const baseId = useId();
  const submission = useIdempotentDocument();
  const confirmation = useSummaryConfirmation<SummaryRow[]>();
  const positions = useMemo(() => reversalPositions(operation), [operation]);
  const units = useUnitsBySku(positions);
  const [quantities, setQuantities] = useState<Readonly<Record<number, string>>>({});
  const [invalidRow, setInvalidRow] = useState<number>();
  const locked = submission.unconfirmed;
  const isTransfer = operation.type === 'transfer';
  const cellId = (itemNumber: number) => `${baseId}-${String(itemNumber)}-reverseQuantity`;
  const defaultValues = useMemo(() => ({ reason: '' }), []);

  // Error de una posición: la fila queda marcada, el foco va a su cantidad y el mensaje la nombra.
  const itemError = (index: number, text: string, id: string) => {
    const position = positions[index];

    setInvalidRow(index);

    if (position !== undefined) {
      window.setTimeout(() => {
        document.getElementById(cellId(position.itemNumber))?.focus();
      }, 0);
    }

    const item = formatItemNumber(position?.itemNumber ?? 0);
    const named = text.toLowerCase().includes(`posición ${item}`);

    return new StatusMessageError({ type: 'E', text: named ? text : t('messages.itemPrefix', { item, text }), id });
  };

  const { Form, Section, Field } = useTransactionForm({
    schema,
    defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('messages.posted', { number: '' }),
    saveFailedMessage: t('reversal.failed'),
    dirty: Object.values(quantities).some((value) => value.trim() !== ''),
    onBack: locked ? undefined : onBack,
    onSave: async ({ reason }) => {
      const rows = positions.flatMap((position, index): (SummaryRow & { index: number })[] => {
        const text = (quantities[position.itemNumber] ?? '').trim();

        if (text === '') {
          return [];
        }

        const quantity = Number(text);

        if (!/^\d+$/.test(text) || quantity < 1 || !Number.isSafeInteger(quantity)) {
          throw itemError(index, t('messages.quantityInvalid'), 'INTEGER_EXPECTED');
        }

        if (quantity > position.net) {
          throw itemError(index, t('reversal.exceedsNet', { quantity: formatNumber(quantity), net: formatNumber(position.net) }), 'REVERSAL_EXCEEDS_REMAINING');
        }

        return [{ position, quantity, index }];
      });

      if (rows.length === 0) {
        throw new StatusMessageError({ type: 'W', text: t('reversal.nothingToReverse'), id: 'NOTHING_TO_REVERSE' });
      }

      if (!(await confirmation.confirm(rows))) {
        throw new SaveCancelled({ type: 'I', text: t('reversal.cancelled') });
      }

      const body: ReversalInput = {
        notes: reason,
        items: rows.map((row) => ({ item_number: row.position.itemNumber, quantity: row.quantity })),
      };

      const reversal = await submission.send(body, (key) => reverseOperation(operation.id, body, key)).catch((error: unknown) => {
        // Un 422 de items.N es de la N-ésima posición enviada; un error con context.item nombra
        // la posición original, que es la fila de la grilla.
        if (error instanceof ApiError && error.code === 'VALIDATION_FAILED') {
          const entry = Object.entries(error.fieldErrors).find(([key]) => /^items\.\d+/.test(key));
          const sent = entry === undefined ? undefined : rows[Number(/^items\.(\d+)/.exec(entry[0])?.[1])];

          if (entry !== undefined && sent !== undefined) {
            throw itemError(sent.index, entry[1][0] ?? problemMessage(error), error.code);
          }
        }

        throw postingError(error, (index, text, id) => itemError(index, text, id), t, {});
      });

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
      onBack();

      return t('messages.posted', { number: reversal.number });
    },
  });

  const specs = useMemo((): FieldColumnSpec<ReversalPosition>[] => {
    const headerOf = (field: string) => label(`fields.${field}`);
    const locations: FieldColumnSpec<ReversalPosition>[] = isTransfer
      ? [
          { field: locationField, value: (row) => row.fromLocation, overrides: { id: 'fromLocation', header: headerOf('fromLocation') } },
          { field: locationField, value: (row) => row.toLocation, overrides: { id: 'toLocation', header: headerOf('toLocation') } },
        ]
      : [{ field: locationField, value: (row) => row.location, overrides: { header: headerOf('location') } }];

    return [
      { field: itemField, value: (row) => row.itemNumber, overrides: { header: headerOf('item') } },
      { field: skuField, value: (row) => row.sku, overrides: { header: headerOf('sku') } },
      { field: productNameField, value: (row) => row.productName, overrides: { header: headerOf('productName') } },
      ...locations,
      { field: originalField, value: (row) => row.original },
      { field: reversedField, value: (row) => row.reversed },
      { field: netField, value: (row) => row.net },
      {
        field: reverseQuantityField,
        value: (row) => {
          const text = (quantities[row.itemNumber] ?? '').trim();

          return text === '' ? null : Number(text);
        },
        overrides: {
          cell: (row) => (
            <EntryCell
              field={reverseQuantityField.id}
              labelText={`${t('fields.reverseQuantity')} ${formatItemNumber(row.itemNumber)}`}
              labelId={`${cellId(row.itemNumber)}-label`}
            >
              <input
                id={cellId(row.itemNumber)}
                className="field-input w-28 text-end"
                inputMode="numeric"
                autoComplete="off"
                aria-labelledby={`${cellId(row.itemNumber)}-label`}
                aria-invalid={positions[invalidRow ?? -1]?.itemNumber === row.itemNumber || undefined}
                readOnly={locked}
                // Una posición ya revertida por completo no admite cantidad.
                disabled={row.net === 0}
                value={quantities[row.itemNumber] ?? ''}
                onChange={(event) => {
                  const value = event.target.value;

                  setQuantities((current) => ({ ...current, [row.itemNumber]: value }));
                  setInvalidRow(undefined);
                }}
              />
            </EntryCell>
          ),
        },
      },
      { field: baseUomField, value: (row) => units.get(row.sku) ?? '', overrides: { header: headerOf('baseUom') } },
    ];
    // cellId depende solo de baseId, que no cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [label, t, isTransfer, quantities, invalidRow, locked, positions, units]);
  const columns = useFieldColumns(specs);

  const fillBalance = () => {
    setQuantities(Object.fromEntries(positions.filter((position) => position.net > 0).map((position) => [position.itemNumber, String(position.net)])));
    setInvalidRow(undefined);
  };

  const typeLabel = (operationTypes as readonly string[]).includes(operation.type)
    ? tLedger(`operationTypes.${operation.type as (typeof operationTypes)[number]}`)
    : operation.type;
  const summary = confirmation.summary;
  const actions: ApplicationAction[] = [{ id: 'balance', label: t('reversal.fillBalance'), disabled: locked, onClick: fillBalance }];

  return (
    <>
      <div className="grid max-w-6xl gap-3">
        <ApplicationToolbar label={t('reversal.toolbar')} actions={actions} />
        <FormSection title={t('sections.header')}>
          <dl className="grid grid-cols-[minmax(8rem,12rem)_1fr] gap-x-4 gap-y-1.5">
            <Row label={tLedger('fields.operation')}>{operation.number}</Row>
            <Row label={tLedger('fields.operationType')}>{typeLabel}</Row>
            <Row label={tLedger('fields.warehouse')}>{operation.warehouse_code ?? operation.warehouse_id}</Row>
          </dl>
        </FormSection>
        <Form>
          <Section name="reversal">
            <Field name="reason" rows={2} required readOnly={locked} />
          </Section>
          <Section name="items">
            <div className="grid gap-1">
              <DataGrid
                label={t('sections.items')}
                columns={columns}
                source={{ kind: 'local', rows: positions }}
                rowKey={(row) => row.itemNumber}
                exportName={`reversion-${operation.number}`}
                onMessage={show}
                isRowInvalid={(row) => positions[invalidRow ?? -1]?.itemNumber === row.itemNumber}
                showCount={false}
              />
              <span className="text-xs text-ink-muted">{t('reversal.hint')}</span>
            </div>
          </Section>
        </Form>
        {locked && <InfoNotice live>{t('messages.locked')}</InfoNotice>}
      </div>

      <ConfirmDialog
        open={summary !== undefined}
        size="wide"
        title={t('reversal.confirmTitle')}
        message={summary === undefined ? '' : t('reversal.confirm', { count: summary.length, number: operation.number })}
        confirmLabel={t('confirm.post')}
        cancelLabel={t('confirm.cancel')}
        onConfirm={() => {
          confirmation.close(true);
        }}
        onCancel={() => {
          confirmation.close(false);
        }}
      >
        {summary !== undefined && <ReversalSummary rows={summary} isTransfer={isTransfer} units={units} />}
      </ConfirmDialog>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

const cellClass = 'border-b border-border px-2 py-1 text-start align-middle';

// Resumen previo a contabilizar (ADR-007): cada posición con lo que se revierte y el saldo que
// le queda después.
function ReversalSummary({ rows, isTransfer, units }: { rows: readonly SummaryRow[]; isTransfer: boolean; units: ReadonlyMap<string, string> }) {
  const { t } = useTranslation('stockOperations');

  return (
    <table className="w-full border-collapse text-sm">
      <thead className="bg-toolbar text-xs text-ink-muted">
        <tr>
          <th scope="col" className={cellClass}>{t('summary.item')}</th>
          <th scope="col" className={cellClass}>{t('summary.product')}</th>
          {isTransfer ? (
            <>
              <th scope="col" className={cellClass}>{t('summary.fromLocation')}</th>
              <th scope="col" className={cellClass}>{t('summary.toLocation')}</th>
            </>
          ) : (
            <th scope="col" className={cellClass}>{t('summary.location')}</th>
          )}
          <th scope="col" className={`${cellClass} text-end`}>{t('reversal.summaryQuantity')}</th>
          <th scope="col" className={`${cellClass} text-end`}>{t('reversal.summaryRemaining')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ position, quantity }) => {
          const unit = units.get(position.sku) ?? '';

          return (
            <tr key={position.itemNumber}>
              <td className={`${cellClass} font-mono`}>{formatItemNumber(position.itemNumber)}</td>
              <td className={cellClass}>
                <span className="font-mono">{position.sku}</span> {position.productName}
              </td>
              {isTransfer ? (
                <>
                  <td className={`${cellClass} font-mono`}>{position.fromLocation}</td>
                  <td className={`${cellClass} font-mono`}>{position.toLocation}</td>
                </>
              ) : (
                <td className={`${cellClass} font-mono`}>{position.location}</td>
              )}
              <td className={`${cellClass} text-end`}>
                {formatNumber(quantity)} {unit}
              </td>
              <td className={`${cellClass} text-end`}>
                {formatNumber(position.net - quantity)} {unit}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Unidad base de cada artículo de la operación, por SKU: la línea del libro no la trae.
function useUnitsBySku(positions: readonly ReversalPosition[]): ReadonlyMap<string, string> {
  const units = useUnits();
  const skus = useMemo(() => [...new Set(positions.map((position) => position.sku))].sort(), [positions]);
  const results = useQueries({
    queries: skus.map((sku) => ({
      queryKey: [...productsQueryKey, 'resolve', sku],
      queryFn: ({ signal }: { signal: AbortSignal }) => resolveProduct(sku, signal).then((product) => product ?? null),
      staleTime: 60_000,
    })),
  });
  const dataKey = results.map((result) => result.dataUpdatedAt).join('|');

  return useMemo(
    () =>
      new Map(
        skus.flatMap((sku, index) => {
          const product = results[index]?.data;
          const code = product === undefined || product === null ? undefined : units.data?.find((unit) => unit.id === product.base_uom_id)?.code;

          return code === undefined ? [] : [[sku, code] as const];
        }),
      ),
    // results cambia de identidad en cada render; el mapa cambia cuando llega una lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skus, dataKey, units.data],
  );
}
