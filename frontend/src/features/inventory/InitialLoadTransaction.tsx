import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { StatusMessageError } from '@/app/shell/statusMessages';
import { SaveCancelled, useTransactionForm } from '@/app/shell/useTransactionForm';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import type { Product } from '@/features/catalog/catalogApi';
import { useUnits } from '@/features/catalog/catalogQueries';
import { WarehouseScopeProvider } from '@/features/warehouses/LocationFields';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { useZones } from '@/features/warehouses/warehouseQueries';
import { WarehouseField } from '@/features/warehouses/WarehouseField';
import { normalizeCode } from '@/features/warehouses/warehousesApi';
import { useIdempotentDocument } from '@/shared/api/idempotency';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { required, textRule } from '@/shared/ui/form/fieldRules';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { ledgerQueryKey } from './movementApi';
import { stocksQueryKey } from './stockApi';
import { StockItemsTable, StockSummaryTable, type SummaryItem } from './StockItemsTable';
import { loadInitialStock, notesMaxLength, type InitialLoadInput } from './stockPostingApi';
import { postingError, useStockDocument, useSummaryConfirmation } from './useStockDocument';

// MB1C: carga inicial de stock (E3.18, D2 de E3), como MB1C con el movimiento 561 de SAP: un
// documento con varias posiciones que se contabiliza completo en una operación, sin umbral de
// aprobación y con auditoría (D15). Solo en ubicaciones de almacenamiento (REG-014).

const locationFields = ['location'] as const;
const serverLocationFields = { location_id: 'location' } as const;

interface Summary {
  warehouse: string;
  items: SummaryItem[];
}

const schema = z.object({ warehouse: required(), notes: textRule(notesMaxLength) });

type HeaderValues = z.input<typeof schema>;

export function InitialLoadTransaction() {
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

  const defaultValues = useMemo((): HeaderValues => ({ warehouse: defaultWarehouse ?? '', notes: '' }), [defaultWarehouse]);

  const { Form, Section, Field, values } = useTransactionForm({
    schema,
    defaultValues,
    namespace: 'stockOperations',
    savedMessage: t('messages.posted', { number: '' }),
    saveFailedMessage: t('initialLoad.failed'),
    dirty: stockDocument.dirty,
    valuesAfterSave: (saved) => ({ ...saved, notes: '' }),
    serverFields: { warehouse_id: 'warehouse' },
    onSave: async (data) => {
      const warehouseCode = normalizeCode(data.warehouse);
      const warehouse = user.warehouses.find((candidate) => candidate.code === warehouseCode);

      if (warehouse === undefined) {
        throw new StatusMessageError({ type: 'E', text: tWarehouses('searchHelp.notAssigned', { code: warehouseCode }), id: 'WAREHOUSE_NOT_ASSIGNED' });
      }

      const resolved = await stockDocument.resolve(warehouse.id, stockDocument.takeFilledRows());

      resolved.forEach(({ locations: { location } }, index) => {
        if (location.is_system) {
          throw stockDocument.itemError(index, t('messages.systemLocation', { location: location.code }), 'SYSTEM_LOCATION_NOT_ALLOWED', 'location');
        }
      });

      const confirmed = await confirmation.confirm({
        warehouse: warehouse.code,
        items: resolved.map((item) => ({ product: item.product, locations: [item.locations.location.code], quantity: item.quantity })),
      });

      if (!confirmed) {
        throw new SaveCancelled({ type: 'I', text: t('initialLoad.cancelled') });
      }

      const notes = data.notes.trim();
      const body: InitialLoadInput = {
        warehouse_id: warehouse.id,
        ...(notes === '' ? {} : { notes }),
        items: resolved.map((item) => ({ product_id: item.product.id, location_id: item.locations.location.id, quantity: item.quantity })),
      };

      const operation = await submission.send(body, (key) => loadInitialStock(body, key)).catch((error: unknown) => {
        throw postingError(error, stockDocument.itemError, t, serverLocationFields);
      });

      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
      stockDocument.reset();

      return t('messages.posted', { number: operation.number });
    },
  });

  const warehouse = user.warehouses.find((candidate) => candidate.code === normalizeCode(values.warehouse));
  const zones = useZones(warehouse?.id);
  const locked = submission.unconfirmed;
  const summary = confirmation.summary;

  return (
    <WarehouseScopeProvider scope={{ warehouseId: warehouse?.id, zones: zones.data ?? [], zonesLoading: zones.isFetching }}>
      <div className="grid gap-3">
        <InfoNotice>{t('initialLoad.notice')}</InfoNotice>
        <Form>
          <Section name="header">
            <Field name="warehouse" as={WarehouseField} required readOnly={locked} />
            <Field name="notes" rows={2} readOnly={locked} />
          </Section>
          <Section name="items">
            <StockItemsTable {...stockDocument.table} locked={locked} hint={t('initialLoad.hint')} />
          </Section>
        </Form>
        {locked && <InfoNotice live>{t('messages.locked')}</InfoNotice>}
      </div>

      <ConfirmDialog
        open={summary !== undefined}
        size="wide"
        title={t('initialLoad.confirmTitle')}
        message={summary === undefined ? '' : t('initialLoad.confirm', { count: summary.items.length, warehouse: summary.warehouse })}
        confirmLabel={t('confirm.post')}
        cancelLabel={t('confirm.cancel')}
        onConfirm={() => {
          confirmation.close(true);
        }}
        onCancel={() => {
          confirmation.close(false);
        }}
      >
        {summary !== undefined && <StockSummaryTable items={summary.items} locationHeaders={[t('summary.location')]} unitCode={unitCode} />}
      </ConfirmDialog>
    </WarehouseScopeProvider>
  );
}
