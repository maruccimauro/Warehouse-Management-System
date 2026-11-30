import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { StatusMessageError, useStatusBar } from '@/app/shell/statusMessages';
import { SaveCancelled, useTransactionForm } from '@/app/shell/useTransactionForm';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import type { Product } from '@/features/catalog/catalogApi';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { useUnits } from '@/features/catalog/catalogQueries';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { locationField } from '@/features/warehouses/warehouseFieldDefinitions';
import { WarehouseField } from '@/features/warehouses/WarehouseField';
import { normalizeCode } from '@/features/warehouses/warehousesApi';
import { ApiError } from '@/shared/api/ApiError';
import { useIdempotentDocument } from '@/shared/api/idempotency';
import { problemMessage } from '@/shared/errors/problemMessage';
import { useFieldColumns, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { formatNumber } from '@/shared/format/format';
import { ApplicationToolbar, type ApplicationAction } from '@/shared/ui/ApplicationToolbar';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { required } from '@/shared/ui/form/fieldRules';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import {
  blockReasons,
  blocksQueryKey,
  blockStock,
  fetchActiveBlocks,
  isBlockReason,
  releaseBlocks,
  type BlockInput,
  type BlockReason,
  type ReleaseInput,
  type StockBlock,
} from './blockApi';
import { blockedAtField, blockedField, blockField, blockNotesField, blockReasonField, pendingField, releasedField, releaseQuantityField } from './inventoryFieldDefinitions';
import { formatItemNumber, itemNumberAt } from './itemNumbers';
import { stocksQueryKey } from './stockApi';
import { EntryCell, StockItemsGrid, type GridItem } from './StockItemsGrid';
import { StockSummaryTable, type SummaryItem } from './StockSummaryTable';
import { fetchStocksOf, notesMaxLength, stockPairKey } from './stockPostingApi';
import { useDocumentScreens } from './useDocumentScreens';
import { useProductsBySku } from './useProductsBySku';
import { postingError, useStockDocument, useSummaryConfirmation } from './useStockDocument';

// MB130: bloquear o desbloquear stock (E3.20, REG-026). Bloquear pone en cuarentena una
// cantidad de una existencia sin moverla: sale del disponible hasta que se desbloquea. Son dos
// acciones distintas (decisión C1 del usuario del 30/11/2026), que se eligen en la pantalla
// inicial junto con el depósito, como la dirección de MB120:
// - Bloquear: grilla de posiciones (artículo, ubicación, cantidad) con el motivo y las notas de
//   cada una. El motivo se propone en la pantalla inicial y se cambia por fila (regla de diseño
//   de pantallas, punto 1, tercer caso); con el motivo Otro, las notas son obligatorias.
// - Desbloquear: los bloqueos activos del depósito, con la cantidad a desbloquear de cada uno.
// Las dos son todo o nada (decisión A7 del 30/11/2026): si una posición falla, no se graba
// ninguna, y la fila queda marcada con lo cargado. Equivalen a los movimientos 344 y 343 de
// SAP con varias posiciones, sin tipos de stock ni movimiento en el libro.

type Action = 'block' | 'unblock';

const actions: readonly Action[] = ['block', 'unblock'];
const locationFields = ['location'] as const;
const serverLocationFields = { location_id: 'location' } as const;

const schema = z.object({ warehouse: required(), action: required(), proposedReason: z.string() });

type HeaderValues = z.input<typeof schema>;

interface BlockSummary {
  kind: 'block';
  warehouse: string;
  items: SummaryItem[];
}

interface ReleaseRow {
  block: StockBlock;
  quantity: number;
  index: number;
}

interface ReleaseSummary {
  kind: 'unblock';
  warehouse: string;
  rows: ReleaseRow[];
}

// Base del nombre del CSV de la grilla de bloqueos.
const blocksExportName = 'bloqueos';

const isAction = (value: string): value is Action => value === 'block' || value === 'unblock';

export function BlockStockTransaction() {
  const { t } = useTranslation('stockOperations');
  const { t: tWarehouses } = useTranslation('warehouses');
  const { show } = useStatusBar();
  const user = useAuthenticatedUser();
  const queryClient = useQueryClient();
  const defaultWarehouse = useDefaultWarehouse();
  const units = useUnits();
  const baseId = useId();
  const submission = useIdempotentDocument();
  const stockDocument = useStockDocument(locationFields);
  const confirmation = useSummaryConfirmation<BlockSummary | ReleaseSummary>();
  const unitCode = (product: Product) => units.data?.find((unit) => unit.id === product.base_uom_id)?.code ?? '';
  const reasonText = (reason: string) => (isBlockReason(reason) ? t(`block.reasons.${reason}`) : reason);

  const initialValues = useMemo((): HeaderValues => ({ warehouse: defaultWarehouse ?? '', action: '', proposedReason: '' }), [defaultWarehouse]);
  const screens = useDocumentScreens(initialValues);
  const locked = submission.unconfirmed;

  // Motivo y notas de cada fila de bloqueo, por la clave de la fila: el motivo sin cambiar es
  // el propuesto.
  const [rowReasons, setRowReasons] = useState<Readonly<Record<number, string>>>({});
  const [rowNotes, setRowNotes] = useState<Readonly<Record<number, string>>>({});
  // Cantidad a desbloquear de cada bloqueo, por su número.
  const [releaseQuantities, setReleaseQuantities] = useState<Readonly<Record<number, string>>>({});
  const [invalidBlock, setInvalidBlock] = useState<number>();

  // Lo fijo del documento: un depósito que el usuario opera, la acción y, al bloquear, el motivo
  // propuesto.
  const checkHeader = (data: HeaderValues) => {
    const warehouseCode = normalizeCode(data.warehouse);
    const warehouse = user.warehouses.find((candidate) => candidate.code === warehouseCode);

    if (warehouse === undefined) {
      throw new StatusMessageError({ type: 'E', text: tWarehouses('searchHelp.notAssigned', { code: warehouseCode }), id: 'WAREHOUSE_NOT_ASSIGNED' });
    }

    if (!isAction(data.action)) {
      throw new StatusMessageError({ type: 'E', text: t('messages.fieldRequired', { field: t('fields.action') }), id: 'REQUIRED_FIELDS_MISSING' });
    }

    if (data.action === 'block' && !isBlockReason(data.proposedReason)) {
      throw new StatusMessageError({ type: 'E', text: t('messages.fieldRequired', { field: t('fields.proposedReason') }), id: 'REQUIRED_FIELDS_MISSING' });
    }

    return { warehouse, action: data.action, proposedReason: data.proposedReason };
  };

  const resetDocument = () => {
    stockDocument.reset();
    setRowReasons({});
    setRowNotes({});
    setReleaseQuantities({});
    setInvalidBlock(undefined);
  };

  const { Form, Section, Field, values, setValue } = useTransactionForm({
    schema,
    defaultValues: screens.defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('block.blocked', { count: 1, numbers: '' }),
    saveFailedMessage: t('block.failed'),
    dirty: stockDocument.dirty || Object.values(releaseQuantities).some((value) => value.trim() !== ''),
    serverFields: { warehouse_id: 'warehouse' },
    onExecute: screens.working
      ? undefined
      : (data, input) => {
          checkHeader(data);
          resetDocument();
          screens.enter({ ...input, warehouse: normalizeCode(input.warehouse) });
        },
    onBack:
      screens.working && !locked
        ? () => {
            resetDocument();
            screens.back();
          }
        : undefined,
    onSave: async (data) => {
      const header = checkHeader(data);
      const message = header.action === 'block' ? await saveBlock(header.warehouse, header.proposedReason as BlockReason) : await saveRelease(header.warehouse);

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: blocksQueryKey });
      resetDocument();
      screens.back();

      return message;
    },
  });

  const working = screens.working;
  const action = isAction(values.action) ? values.action : undefined;
  const warehouse = user.warehouses.find((candidate) => candidate.code === normalizeCode(values.warehouse));

  // El motivo propuesto depende de la acción: solo se pide al bloquear.
  useEffect(() => {
    if (action !== 'block' && values.proposedReason !== '') {
      setValue('proposedReason', '');
    }
  }, [action, values.proposedReason, setValue]);

  const reasonOf = (key: number): string => rowReasons[key] ?? values.proposedReason;
  const notesCellId = (key: number) => `${baseId}-${String(key)}-notes`;

  const saveBlock = async (target: { id: number; code: string }, proposed: BlockReason): Promise<string> => {
    const filled = stockDocument.takeFilledRows();

    // Con el motivo Otro, las notas explican el bloqueo (REG-026).
    filled.forEach((row, index) => {
      const reason = rowReasons[row.key] ?? proposed;
      const notes = (rowNotes[row.key] ?? '').trim();

      if (notes.length > notesMaxLength) {
        throw stockDocument.itemError(index, t('block.notesTooLong', { max: notesMaxLength }), 'VALIDATION_FAILED');
      }

      if (reason === 'other' && notes === '') {
        const error = stockDocument.itemError(index, t('block.notesRequired'), 'REQUIRED_FIELDS_MISSING');

        window.setTimeout(() => {
          document.getElementById(notesCellId(row.key))?.focus();
        }, 0);

        throw error;
      }
    });

    const resolved = await stockDocument.resolve(target.id, filled);
    const stocks = await fetchStocksOf(
      target.id,
      resolved.map((item) => ({ productId: item.product.id, locationId: item.locations.location.id })),
    );
    const reasons = filled.map((row) => {
      const reason = rowReasons[row.key] ?? proposed;

      return isBlockReason(reason) ? reason : proposed;
    });
    const notes = filled.map((row) => (rowNotes[row.key] ?? '').trim());

    const confirmed = await confirmation.confirm({
      kind: 'block',
      warehouse: target.code,
      items: resolved.map((item, index) => ({
        product: item.product,
        locations: [item.locations.location.code],
        quantity: item.quantity,
        available: stocks.get(stockPairKey(item.product.id, item.locations.location.id))?.quantity_available ?? 0,
        extra: [reasonText(reasons[index] ?? proposed), notes[index] ?? ''],
      })),
    });

    if (!confirmed) {
      throw new SaveCancelled({ type: 'I', text: t('block.cancelled') });
    }

    const body: BlockInput = {
      warehouse_id: target.id,
      items: resolved.map((item, index) => {
        const text = notes[index] ?? '';

        return {
          product_id: item.product.id,
          location_id: item.locations.location.id,
          quantity: item.quantity,
          reason_code: reasons[index] ?? proposed,
          ...(text === '' ? {} : { notes: text }),
        };
      }),
    };

    const blocks = await submission.send(body, (key) => blockStock(body, key)).catch((error: unknown) => {
      throw postingError(error, stockDocument.itemError, t, serverLocationFields);
    });

    return t('block.blocked', { count: blocks.length, numbers: blocks.map((block) => String(block.id)).join(', ') });
  };

  const activeBlocks = useQuery({
    queryKey: [...blocksQueryKey, 'active', warehouse?.id ?? 0],
    queryFn: ({ signal }) => fetchActiveBlocks(warehouse?.id ?? 0, signal),
    enabled: working && action === 'unblock' && warehouse !== undefined,
  });
  const blocks = useMemo(() => activeBlocks.data ?? [], [activeBlocks.data]);

  // Error de un bloqueo: la fila queda marcada y el foco va a su cantidad.
  const blockError = (index: number, text: string, id: string) => {
    const block = blocks[index];

    setInvalidBlock(block?.id);

    if (block !== undefined) {
      window.setTimeout(() => {
        document.getElementById(releaseCellId(block.id))?.focus();
      }, 0);
    }

    return new StatusMessageError({ type: 'E', text, id });
  };
  const releaseCellId = (blockId: number) => `${baseId}-${String(blockId)}-releaseQuantity`;

  const saveRelease = async (target: { id: number; code: string }): Promise<string> => {
    const rows = blocks.flatMap((block, index): ReleaseRow[] => {
      const text = (releaseQuantities[block.id] ?? '').trim();

      if (text === '') {
        return [];
      }

      const quantity = Number(text);

      if (!/^\d+$/.test(text) || quantity < 1 || !Number.isSafeInteger(quantity)) {
        throw blockError(index, t('block.blockPrefix', { block: block.id, text: t('messages.quantityInvalid') }), 'INTEGER_EXPECTED');
      }

      if (quantity > block.quantity_remaining) {
        throw blockError(
          index,
          t('block.blockPrefix', {
            block: block.id,
            text: t('block.exceedsPending', { quantity: formatNumber(quantity), pending: formatNumber(block.quantity_remaining) }),
          }),
          'STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING',
        );
      }

      return [{ block, quantity, index }];
    });

    if (rows.length === 0) {
      throw new StatusMessageError({ type: 'W', text: t('block.nothingToUnblock'), id: 'NOTHING_TO_UNBLOCK' });
    }

    if (!(await confirmation.confirm({ kind: 'unblock', warehouse: target.code, rows }))) {
      throw new SaveCancelled({ type: 'I', text: t('block.unblockCancelled') });
    }

    const body: ReleaseInput = { warehouse_id: target.id, items: rows.map((row) => ({ block_id: row.block.id, quantity: row.quantity })) };

    const released = await submission.send(body, (key) => releaseBlocks(body, key)).catch((error: unknown) => {
      // La posición del servidor (items.N o context.item) es la del envío: se marca su bloqueo.
      if (error instanceof ApiError) {
        const entry = Object.entries(error.fieldErrors).find(([key]) => /^items\.\d+/.test(key));
        const sentIndex = entry !== undefined ? Number(/^items\.(\d+)/.exec(entry[0])?.[1]) : sentIndexOf(error.context?.['item']);
        const sent = sentIndex === undefined ? undefined : rows[sentIndex];

        if (sent !== undefined) {
          throw blockError(sent.index, entry?.[1][0] ?? problemMessage(error), error.code);
        }
      }

      throw postingError(error, (index, text, id) => blockError(index, text, id), t, {});
    });

    return t('block.unblocked', { count: released.length, numbers: released.map((block) => String(block.id)).join(', ') });
  };

  const fillPending = () => {
    setReleaseQuantities(Object.fromEntries(blocks.map((block) => [block.id, String(block.quantity_remaining)])));
    setInvalidBlock(undefined);
  };

  const summary = confirmation.summary;
  const actionOptions = [{ value: '', label: t('block.selectAction') }, ...actions.map((value) => ({ value, label: t(`block.actions.${value}`) }))];
  const reasonOptions = [{ value: '', label: t('block.selectReason') }, ...blockReasons.map((value) => ({ value, label: reasonText(value) }))];
  const toolbar: ApplicationAction[] =
    working && action === 'unblock' ? [{ id: 'pending', label: t('block.fillPending'), disabled: locked || blocks.length === 0, onClick: fillPending }] : [];

  return (
    <>
      <div className="grid gap-3">
        <ApplicationToolbar label={t('block.toolbar')} actions={toolbar} />
        <Form>
          <Section name="header">
            <Field name="warehouse" as={WarehouseField} required readOnly={working} />
            <Field name="action" options={actionOptions} required readOnly={working} />
            <Field name="proposedReason" options={reasonOptions} required={action === 'block'} readOnly={working || action !== 'block'} />
          </Section>
          {working && action === 'block' && (
            <Section name="items">
              <BlockItemsGrid
                stockDocument={stockDocument}
                locked={locked}
                reasonOf={reasonOf}
                notesOf={(key) => rowNotes[key] ?? ''}
                notesCellId={notesCellId}
                reasonOptions={reasonOptions.slice(1)}
                onReason={(key, value) => {
                  setRowReasons((current) => ({ ...current, [key]: value }));
                }}
                onNotes={(key, value) => {
                  setRowNotes((current) => ({ ...current, [key]: value }));
                }}
              />
            </Section>
          )}
          {working && action === 'unblock' && (
            <Section name="blocks">
              <ActiveBlocksGrid
                blocks={blocks}
                loading={activeBlocks.isPending}
                locked={locked}
                quantities={releaseQuantities}
                invalidBlock={invalidBlock}
                cellId={releaseCellId}
                reasonText={reasonText}
                onChange={(blockId, value) => {
                  setReleaseQuantities((current) => ({ ...current, [blockId]: value }));
                  setInvalidBlock(undefined);
                }}
                onMessage={show}
              />
            </Section>
          )}
        </Form>
        {locked && <InfoNotice live>{t('messages.locked')}</InfoNotice>}
      </div>

      <ConfirmDialog
        open={summary !== undefined}
        size="wide"
        title={summary?.kind === 'unblock' ? t('block.unblockConfirmTitle') : t('block.confirmTitle')}
        message={
          summary === undefined
            ? ''
            : summary.kind === 'block'
              ? t('block.confirm', { count: summary.items.length, warehouse: summary.warehouse })
              : t('block.unblockConfirm', { count: summary.rows.length, warehouse: summary.warehouse })
        }
        confirmLabel={summary?.kind === 'unblock' ? t('block.actions.unblock') : t('block.actions.block')}
        cancelLabel={t('confirm.cancel')}
        onConfirm={() => {
          confirmation.close(true);
        }}
        onCancel={() => {
          confirmation.close(false);
        }}
      >
        {summary?.kind === 'block' && (
          <StockSummaryTable
            items={summary.items}
            locationHeaders={[t('summary.location')]}
            availableHeader={t('summary.availableAtLocation')}
            extraHeaders={[t('summary.reason'), t('summary.notes')]}
            unitCode={unitCode}
          />
        )}
        {summary?.kind === 'unblock' && <ReleaseSummaryTable rows={summary.rows} reasonText={reasonText} />}
      </ConfirmDialog>
    </>
  );
}

// Posición del envío que nombra un error del servidor (context.item: 10, 20, 30).
function sentIndexOf(item: unknown): number | undefined {
  return typeof item === 'number' && item > 0 && item % 10 === 0 ? item / 10 - 1 : undefined;
}

interface BlockItemsGridProps {
  stockDocument: ReturnType<typeof useStockDocument<'location'>>;
  locked: boolean;
  reasonOf: (key: number) => string;
  notesOf: (key: number) => string;
  notesCellId: (key: number) => string;
  reasonOptions: readonly { value: string; label: string }[];
  onReason: (key: number, value: string) => void;
  onNotes: (key: number, value: string) => void;
}

// Grilla de posiciones del bloqueo: la de todo documento de stock con el motivo y las notas de
// cada posición al final.
function BlockItemsGrid({ stockDocument, locked, reasonOf, notesOf, notesCellId, reasonOptions, onReason, onNotes }: BlockItemsGridProps) {
  const { t } = useTranslation('stockOperations');

  const extraColumns = useMemo(
    (): FieldColumnSpec<GridItem<'location'>>[] => [
      {
        field: blockReasonField,
        value: (item) => reasonOf(item.row.key),
        overrides: {
          cell: (item) => (
            <EntryCell field={blockReasonField.id} labelText={`${t('fields.blockReason')} ${formatItemNumber(itemNumberAt(item.index))}`} labelId={`${notesCellId(item.row.key)}-reason-label`}>
              <select
                className="field-input"
                aria-labelledby={`${notesCellId(item.row.key)}-reason-label`}
                disabled={locked || !item.enabled}
                value={reasonOf(item.row.key)}
                onChange={(event) => {
                  onReason(item.row.key, event.target.value);
                }}
              >
                {reasonOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </EntryCell>
          ),
        },
      },
      {
        field: blockNotesField,
        value: (item) => notesOf(item.row.key),
        overrides: {
          cell: (item) => (
            <EntryCell field={blockNotesField.id} labelText={`${t('fields.blockNotes')} ${formatItemNumber(itemNumberAt(item.index))}`} labelId={`${notesCellId(item.row.key)}-label`}>
              <input
                id={notesCellId(item.row.key)}
                className="field-input w-56"
                autoComplete="off"
                aria-labelledby={`${notesCellId(item.row.key)}-label`}
                readOnly={locked}
                disabled={!item.enabled}
                value={notesOf(item.row.key)}
                onChange={(event) => {
                  onNotes(item.row.key, event.target.value);
                }}
              />
            </EntryCell>
          ),
        },
      },
    ],
    [t, reasonOf, notesOf, notesCellId, reasonOptions, locked, onReason, onNotes],
  );

  return <StockItemsGrid {...stockDocument.grid} locked={locked} hint={t('block.hint')} extraColumns={extraColumns} />;
}

interface ActiveBlocksGridProps {
  blocks: readonly StockBlock[];
  loading: boolean;
  locked: boolean;
  quantities: Readonly<Record<number, string>>;
  invalidBlock: number | undefined;
  cellId: (blockId: number) => string;
  reasonText: (reason: string) => string;
  onChange: (blockId: number, value: string) => void;
  onMessage: ReturnType<typeof useStatusBar>['show'];
}

// Bloqueos activos del depósito con lo bloqueado, lo ya desbloqueado, lo pendiente y la
// cantidad a desbloquear, que es lo único que se edita.
function ActiveBlocksGrid({ blocks, loading, locked, quantities, invalidBlock, cellId, reasonText, onChange, onMessage }: ActiveBlocksGridProps) {
  const { t } = useTranslation('stockOperations');
  const products = useProductsBySku(useMemo(() => blocks.map((block) => block.sku ?? ''), [blocks]));

  const specs = useMemo(
    (): FieldColumnSpec<StockBlock>[] => [
      { field: blockField, value: (block) => block.id },
      { field: skuField, value: (block) => block.sku ?? '' },
      { field: productNameField, value: (block) => products.get(block.sku ?? '')?.name ?? '' },
      { field: locationField, value: (block) => block.location_code ?? '' },
      { field: blockReasonField, value: (block) => reasonText(block.reason_code) },
      { field: blockNotesField, value: (block) => block.notes ?? '' },
      { field: blockedField, value: (block) => block.quantity },
      { field: releasedField, value: (block) => block.quantity_released },
      { field: pendingField, value: (block) => block.quantity_remaining },
      {
        field: releaseQuantityField,
        value: (block) => {
          const text = (quantities[block.id] ?? '').trim();

          return text === '' ? null : Number(text);
        },
        overrides: {
          cell: (block) => (
            <EntryCell field={releaseQuantityField.id} labelText={`${t('fields.releaseQuantity')} ${String(block.id)}`} labelId={`${cellId(block.id)}-label`}>
              <input
                id={cellId(block.id)}
                className="field-input w-28 text-end"
                inputMode="numeric"
                autoComplete="off"
                aria-labelledby={`${cellId(block.id)}-label`}
                aria-invalid={invalidBlock === block.id || undefined}
                readOnly={locked}
                value={quantities[block.id] ?? ''}
                onChange={(event) => {
                  onChange(block.id, event.target.value);
                }}
              />
            </EntryCell>
          ),
        },
      },
      { field: baseUomField, value: (block) => products.get(block.sku ?? '')?.unit ?? '' },
      { field: blockedAtField, value: (block) => block.created_at },
    ],
    [t, products, quantities, invalidBlock, cellId, locked, reasonText, onChange],
  );
  const columns = useFieldColumns(specs);

  if (!loading && blocks.length === 0) {
    return <InfoNotice>{t('block.noActiveBlocks')}</InfoNotice>;
  }

  return (
    <div className="grid gap-1">
      <DataGrid
        label={t('sections.blocks')}
        columns={columns}
        source={{ kind: 'local', rows: blocks }}
        rowKey={(block) => block.id}
        exportName={blocksExportName}
        onMessage={onMessage}
        isRowInvalid={(block) => block.id === invalidBlock}
        showCount={false}
      />
      <span className="text-xs text-ink-muted">{t('block.unblockHint')}</span>
    </div>
  );
}

const cellClass = 'border-b border-border px-2 py-1 text-start align-middle';

// Resumen del desbloqueo: cada bloqueo con lo que se desbloquea y lo que queda bloqueado.
function ReleaseSummaryTable({ rows, reasonText }: { rows: readonly ReleaseRow[]; reasonText: (reason: string) => string }) {
  const { t } = useTranslation('stockOperations');

  return (
    <table className="w-full border-collapse text-sm">
      <thead className="bg-toolbar text-xs text-ink-muted">
        <tr>
          <th scope="col" className={cellClass}>{t('summary.block')}</th>
          <th scope="col" className={cellClass}>{t('summary.product')}</th>
          <th scope="col" className={cellClass}>{t('summary.location')}</th>
          <th scope="col" className={cellClass}>{t('summary.reason')}</th>
          <th scope="col" className={`${cellClass} text-end`}>{t('summary.unblocks')}</th>
          <th scope="col" className={`${cellClass} text-end`}>{t('summary.remainsBlocked')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ block, quantity }) => (
          <tr key={block.id}>
            <td className={`${cellClass} font-mono`}>{block.id}</td>
            <td className={`${cellClass} font-mono`}>{block.sku}</td>
            <td className={`${cellClass} font-mono`}>{block.location_code}</td>
            <td className={cellClass}>{reasonText(block.reason_code)}</td>
            <td className={`${cellClass} text-end`}>{formatNumber(quantity)}</td>
            <td className={`${cellClass} text-end`}>{formatNumber(block.quantity_remaining - quantity)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
