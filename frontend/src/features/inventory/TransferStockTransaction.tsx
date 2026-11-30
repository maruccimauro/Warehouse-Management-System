import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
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
import { fetchStocksOf, notesMaxLength, stockPairKey, transferStock, type TransferInput } from './stockPostingApi';
import { useDocumentScreens } from './useDocumentScreens';
import { postingError, useStockDocument, useSummaryConfirmation } from './useStockDocument';

// LT10: transferencia de stock entre ubicaciones de un depósito (E3.17), como LT10 y MIGO 311
// de SAP: un documento con varias posiciones (decisión A3 del 30/11/2026), Grabar muestra el
// resumen y Contabilizar lo registra (A1 y A2). El documento es todo o nada: una posición que
// no se puede mover rechaza todas, y el error nombra la posición y la marca en la grilla (A5).
// Pantalla inicial con el depósito (F8) y pantalla de trabajo con notas y posiciones, como
// LT10 y MB1C de SAP (regla de diseño de pantallas, punto 1).

const locationFields = ['fromLocation', 'toLocation'] as const;
const serverLocationFields = { from_location_id: 'fromLocation', to_location_id: 'toLocation' } as const;

interface Summary {
  warehouse: string;
  items: SummaryItem[];
}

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
  const stockDocument = useStockDocument(locationFields);
  const confirmation = useSummaryConfirmation<Summary>();
  const unitCode = (product: Product) => units.data?.find((unit) => unit.id === product.base_uom_id)?.code ?? '';

  const initialValues = useMemo((): HeaderValues => ({ warehouse: defaultWarehouse ?? '', notes: '' }), [defaultWarehouse]);
  const screens = useDocumentScreens(initialValues);
  const locked = submission.unconfirmed;

  // Depósito del documento, entre los que el usuario opera.
  const operatedWarehouse = (code: string) => {
    const warehouseCode = normalizeCode(code);
    const warehouse = user.warehouses.find((candidate) => candidate.code === warehouseCode);

    if (warehouse === undefined) {
      throw new StatusMessageError({ type: 'E', text: tWarehouses('searchHelp.notAssigned', { code: warehouseCode }), id: 'WAREHOUSE_NOT_ASSIGNED' });
    }

    return warehouse;
  };

  const { Form, Section, Field } = useTransactionForm({
    schema,
    defaultValues: screens.defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('messages.posted', { number: '' }),
    saveFailedMessage: t('transfer.failed'),
    dirty: stockDocument.dirty,
    valuesAfterSave: (saved) => ({ ...saved, notes: '' }),
    serverFields: { warehouse_id: 'warehouse' },
    onExecute: screens.working
      ? undefined
      : (data, input) => {
          operatedWarehouse(data.warehouse);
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
      const warehouse = operatedWarehouse(data.warehouse);

      const resolved = await stockDocument.resolve(warehouse.id, stockDocument.takeFilledRows());

      resolved.forEach(({ locations: { fromLocation: from, toLocation: to } }, index) => {
        if (from.id === to.id) {
          throw stockDocument.itemError(index, t('messages.sameLocation', { location: from.code }), 'SAME_SOURCE_AND_DESTINATION', 'toLocation');
        }

        if (to.is_system) {
          throw stockDocument.itemError(index, t('messages.systemLocation', { location: to.code }), 'SYSTEM_LOCATION_NOT_ALLOWED', 'toLocation');
        }
      });

      const stocks = await fetchStocksOf(
        warehouse.id,
        resolved.map((item) => ({ productId: item.product.id, locationId: item.locations.fromLocation.id })),
      );

      const confirmed = await confirmation.confirm({
        warehouse: warehouse.code,
        items: resolved.map((item) => ({
          product: item.product,
          locations: [item.locations.fromLocation.code, item.locations.toLocation.code],
          quantity: item.quantity,
          available: stocks.get(stockPairKey(item.product.id, item.locations.fromLocation.id))?.quantity_available ?? 0,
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
          from_location_id: item.locations.fromLocation.id,
          to_location_id: item.locations.toLocation.id,
          quantity: item.quantity,
        })),
      };

      const operation = await submission.send(body, (key) => transferStock(body, key)).catch((error: unknown) => {
        throw postingError(error, stockDocument.itemError, t, serverLocationFields);
      });

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
      stockDocument.reset();
      screens.back();

      return t('messages.posted', { number: operation.number });
    },
  });

  const summary = confirmation.summary;

  return (
    <>
      <div className="grid gap-3">
        <Form>
          <Section name="header">
            <Field name="warehouse" as={WarehouseField} required readOnly={screens.working} />
            {screens.working && <Field name="notes" rows={2} readOnly={locked} />}
          </Section>
          {screens.working && (
            <Section name="items">
              <StockItemsGrid {...stockDocument.grid} locked={locked} hint={t('transfer.hint')} />
            </Section>
          )}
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
          confirmation.close(true);
        }}
        onCancel={() => {
          confirmation.close(false);
        }}
      >
        {summary !== undefined && (
          <StockSummaryTable
            items={summary.items}
            locationHeaders={[t('summary.fromLocation'), t('summary.toLocation')]}
            availableHeader={t('summary.available')}
            unitCode={unitCode}
          />
        )}
      </ConfirmDialog>
    </>
  );
}
