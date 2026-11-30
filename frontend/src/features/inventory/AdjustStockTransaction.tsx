import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { StatusMessageError } from '@/app/shell/statusMessages';
import { SaveCancelled, useTransactionForm } from '@/app/shell/useTransactionForm';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import type { Product } from '@/features/catalog/catalogApi';
import { useUnits } from '@/features/catalog/catalogQueries';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { WarehouseField } from '@/features/warehouses/WarehouseField';
import { normalizeCode } from '@/features/warehouses/warehousesApi';
import { useIdempotentDocument } from '@/shared/api/idempotency';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { required, textRule } from '@/shared/ui/form/fieldRules';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { ledgerQueryKey } from './movementApi';
import { stocksQueryKey } from './stockApi';
import { StockItemsGrid } from './StockItemsGrid';
import { StockSummaryTable, type SummaryItem } from './StockSummaryTable';
import {
  adjustmentReasons,
  adjustStock,
  fetchStocksOf,
  notesMaxLength,
  stockPairKey,
  type AdjustmentDirection,
  type AdjustmentInput,
  type PostedAdjustment,
} from './stockPostingApi';
import { useDocumentScreens } from './useDocumentScreens';
import { postingError, useStockDocument, useSummaryConfirmation } from './useStockDocument';

// MB120: ajuste de stock con motivo (E3.18, CU-04), como MI07 o los movimientos 551, 711 y 712
// de SAP: un documento con una dirección, un motivo y varias posiciones (A3). Cada posición que
// supera el umbral de aprobación de su artículo queda pendiente (REG-024) y las demás se
// contabilizan en una operación; el servidor responde 202 si hay pendientes y el mensaje S
// informa el número del documento y cuántas posiciones esperan aprobación. Pantalla inicial
// con depósito, dirección y motivo (F8), que valen para todo el documento, y pantalla de
// trabajo con notas y posiciones (regla de diseño de pantallas, punto 1).

const locationFields = ['location'] as const;
const serverLocationFields = { location_id: 'location' } as const;
const directions: readonly AdjustmentDirection[] = ['in', 'out'];
const noReasons: readonly string[] = [];

interface Summary {
  warehouse: string;
  direction: AdjustmentDirection;
  reason: string;
  items: SummaryItem[];
}

const schema = z.object({
  warehouse: required(),
  direction: required(),
  reason: required(),
  notes: textRule(notesMaxLength),
});

type HeaderValues = z.input<typeof schema>;

const isDirection = (value: string): value is AdjustmentDirection => value === 'in' || value === 'out';

export function AdjustStockTransaction() {
  const { t } = useTranslation('stockOperations');
  const { t: tLedger } = useTranslation('ledger');
  const { t: tWarehouses } = useTranslation('warehouses');
  const user = useAuthenticatedUser();
  const queryClient = useQueryClient();
  const defaultWarehouse = useDefaultWarehouse();
  const units = useUnits();
  const submission = useIdempotentDocument();
  const stockDocument = useStockDocument(locationFields);
  const confirmation = useSummaryConfirmation<Summary>();
  const unitCode = (product: Product) => units.data?.find((unit) => unit.id === product.base_uom_id)?.code ?? '';
  const reasonText = (reason: string) => tLedger(`reasons.${reason}` as 'reasons.damage');
  const directionText = (direction: AdjustmentDirection) => tLedger(`directions.${direction}`);

  const initialValues = useMemo(
    (): HeaderValues => ({ warehouse: defaultWarehouse ?? '', direction: '', reason: '', notes: '' }),
    [defaultWarehouse],
  );
  const screens = useDocumentScreens(initialValues);
  const locked = submission.unconfirmed;

  // Lo fijo del documento: un depósito que el usuario opera y un motivo de la dirección.
  const checkHeader = (data: { warehouse: string; direction: string; reason: string }) => {
    const warehouseCode = normalizeCode(data.warehouse);
    const warehouse = user.warehouses.find((candidate) => candidate.code === warehouseCode);

    if (warehouse === undefined) {
      throw new StatusMessageError({ type: 'E', text: tWarehouses('searchHelp.notAssigned', { code: warehouseCode }), id: 'WAREHOUSE_NOT_ASSIGNED' });
    }

    const direction = data.direction;

    if (!isDirection(direction) || !adjustmentReasons[direction].includes(data.reason)) {
      throw new StatusMessageError({ type: 'E', text: t('messages.fieldRequired', { field: t('fields.reason') }), id: 'REQUIRED_FIELDS_MISSING' });
    }

    return { warehouse, direction };
  };

  const postedMessage = (adjustment: PostedAdjustment) => {
    const pending = adjustment.items.filter((item) => item.status === 'pending').length;
    const operation = adjustment.items.find((item) => item.operation_number !== null)?.operation_number ?? null;

    if (pending === 0) {
      return t('adjust.posted', { number: adjustment.number, operation: operation ?? '' });
    }

    if (operation === null) {
      return t('adjust.pending', { number: adjustment.number, count: pending });
    }

    return t('adjust.partial', { number: adjustment.number, count: pending, total: adjustment.items.length, operation });
  };

  const { Form, Section, Field, values, setValue } = useTransactionForm({
    schema,
    defaultValues: screens.defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('adjust.posted', { number: '', operation: '' }),
    saveFailedMessage: t('adjust.failed'),
    dirty: stockDocument.dirty,
    valuesAfterSave: (saved) => ({ ...saved, notes: '' }),
    serverFields: { warehouse_id: 'warehouse', reason_code: 'reason' },
    onExecute: screens.working
      ? undefined
      : (data, input) => {
          checkHeader(data);
          screens.enter({ ...input, warehouse: normalizeCode(input.warehouse), notes: '' });
        },
    onBack:
      screens.working && !locked
        ? () => {
            stockDocument.reset();
            screens.back();
          }
        : undefined,
    onSave: async (data) => {
      const { warehouse, direction } = checkHeader(data);

      const resolved = await stockDocument.resolve(warehouse.id, stockDocument.takeFilledRows());

      // Un ajuste de entrada no tiene como destino una ubicación de sistema (REG-014); uno de
      // salida sí, porque registra una pérdida real.
      if (direction === 'in') {
        resolved.forEach(({ locations: { location } }, index) => {
          if (location.is_system) {
            throw stockDocument.itemError(index, t('messages.systemLocation', { location: location.code }), 'SYSTEM_LOCATION_NOT_ALLOWED', 'location');
          }
        });
      }

      const stocks =
        direction === 'out'
          ? await fetchStocksOf(
              warehouse.id,
              resolved.map((item) => ({ productId: item.product.id, locationId: item.locations.location.id })),
            )
          : undefined;

      const confirmed = await confirmation.confirm({
        warehouse: warehouse.code,
        direction,
        reason: data.reason,
        items: resolved.map((item) => ({
          product: item.product,
          locations: [item.locations.location.code],
          quantity: item.quantity,
          ...(stocks === undefined
            ? {}
            : { available: stocks.get(stockPairKey(item.product.id, item.locations.location.id))?.quantity_available ?? 0 }),
        })),
      });

      if (!confirmed) {
        throw new SaveCancelled({ type: 'I', text: t('adjust.cancelled') });
      }

      const notes = data.notes.trim();
      const body: AdjustmentInput = {
        warehouse_id: warehouse.id,
        direction,
        reason_code: data.reason,
        ...(notes === '' ? {} : { notes }),
        items: resolved.map((item) => ({ product_id: item.product.id, location_id: item.locations.location.id, quantity: item.quantity })),
      };

      const adjustment = await submission.send(body, (key) => adjustStock(body, key)).catch((error: unknown) => {
        throw postingError(error, stockDocument.itemError, t, serverLocationFields);
      });

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
      stockDocument.reset();
      screens.back();

      return postedMessage(adjustment);
    },
  });

  const summary = confirmation.summary;
  const reasons = isDirection(values.direction) ? adjustmentReasons[values.direction] : noReasons;

  // El motivo depende de la dirección: al cambiarla, se vacía si ya no corresponde.
  useEffect(() => {
    if (values.reason !== '' && !reasons.includes(values.reason)) {
      setValue('reason', '');
    }
  }, [reasons, values.reason, setValue]);

  const directionOptions = [{ value: '', label: t('adjust.selectDirection') }, ...directions.map((value) => ({ value, label: directionText(value) }))];
  const reasonOptions = [{ value: '', label: t('adjust.selectReason') }, ...reasons.map((value) => ({ value, label: reasonText(value) }))];

  return (
    <>
      <div className="grid gap-3">
        <Form>
          <Section name="header">
            <Field name="warehouse" as={WarehouseField} required readOnly={screens.working} />
            <Field name="direction" options={directionOptions} required readOnly={screens.working} />
            <Field name="reason" options={reasonOptions} required readOnly={screens.working} />
            {screens.working && <Field name="notes" rows={2} readOnly={locked} />}
          </Section>
          {screens.working && (
            <Section name="items">
              <StockItemsGrid {...stockDocument.grid} locked={locked} hint={t('adjust.hint')} />
            </Section>
          )}
        </Form>
        {locked && <InfoNotice live>{t('messages.locked')}</InfoNotice>}
      </div>

      <ConfirmDialog
        open={summary !== undefined}
        size="wide"
        title={t('adjust.confirmTitle')}
        message={
          summary === undefined
            ? ''
            : t('adjust.confirm', {
                count: summary.items.length,
                warehouse: summary.warehouse,
                direction: directionText(summary.direction),
                reason: reasonText(summary.reason),
              })
        }
        confirmLabel={t('confirm.post')}
        cancelLabel={t('confirm.cancel')}
        onConfirm={() => {
          confirmation.close(true);
        }}
        onCancel={() => {
          confirmation.close(false);
        }}
      >
        {summary !== undefined && (
          <StockSummaryTable
            items={summary.items}
            locationHeaders={[t('summary.location')]}
            availableHeader={summary.direction === 'out' ? t('summary.availableAtLocation') : undefined}
            unitCode={unitCode}
          />
        )}
      </ConfirmDialog>
    </>
  );
}
