import { useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { errorMessage, useStatusBar } from '@/app/shell/statusMessages';
import { useInitialScreenFlow } from '@/app/shell/useInitialScreenFlow';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { locationField, warehouseField } from '@/features/warehouses/warehouseFieldDefinitions';
import { selectionField, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { formatDateTime } from '@/shared/format/format';
import { FormSection } from '@/shared/ui/form/FormSection';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue } from '@/shared/ui/selection/selection';
import type { SelectionField } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { adjustmentLinkParams, fetchAdjustment, findAdjustmentId, normalizeAdjustmentNumber, type Adjustment, type AdjustmentItem } from './adjustmentApi';
import {
  adjustmentDirectionField,
  adjustmentField,
  adjustmentReasonField,
  adjustmentStatusField,
  approvalThresholdField,
  decidedAtField,
  decidedByField,
  decisionNotesField,
  itemField,
  operationField,
  quantityField,
  requestedAtField,
  requesterField,
} from './inventoryFieldDefinitions';
import { operationLink } from './movementApi';

// MB123: visualizar documento de ajuste (E3.24, A12). Pantalla inicial con el número del
// documento; con F8, la cabecera (depósito, dirección, motivo, notas, solicitante y fecha) y
// todas sus posiciones con su estado: las contabilizadas al crearlo, las pendientes de
// aprobación y las ya decididas, con quién y cuándo las decidió y la operación que las
// contabilizó, que abre MB03. Solo consulta: aprobar y rechazar es de la lista de solicitudes
// (MB121). MB03 la abre con el documento cargado. Sin permiso propio: alcanza con el alcance de
// consulta (REG-005).
export function AdjustmentDisplayTransaction() {
  const { t } = useTranslation('adjustments');
  const { show } = useStatusBar();
  const [searchParams, setSearchParams] = useSearchParams();
  const flow = useInitialScreenFlow((adjustment: Adjustment) => adjustment.number);

  const load = async (typed: string) => {
    const number = normalizeAdjustmentNumber(typed);

    try {
      const id = /^\d{1,18}$/.test(number) ? await findAdjustmentId(number) : undefined;

      if (id === undefined) {
        show({ type: 'E', text: t('display.notFound', { number: typed.trim() }), id: 'ADJUSTMENT_NOT_FOUND' });

        return;
      }

      flow.open(await fetchAdjustment(id));
    } catch (error) {
      show(errorMessage(error, t('display.loadFailed')));
    }
  };

  // Abierta desde un enlace (MB03): lee el documento sin esperar F8 y quita el parámetro para
  // que F3 vuelva a una pantalla inicial normal.
  const linked = searchParams.get(adjustmentLinkParams.adjustment);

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
      <AdjustmentInitialScreen
        initial={flow.last ?? linked ?? ''}
        onContinue={(number) => {
          void load(number);
        }}
      />
    );
  }

  return <AdjustmentDetail adjustment={flow.target} onBack={flow.close} />;
}

function AdjustmentInitialScreen({ initial, onContinue }: { initial: string; onContinue: (number: string) => void }) {
  const { t } = useTranslation('adjustments');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();

  const fields = useMemo((): SelectionField[] => [selectionField(adjustmentField, tFields, { kind: 'parameter', required: true })], [tFields]);
  const selection = useSelectionScreen(fields, { adjustment: initial });

  useTransactionActions({
    execute: () => {
      const values = selection.validate(show);

      if (values !== undefined) {
        onContinue(parameterValue(values, 'adjustment'));
      }
    },
  });

  return <SelectionScreen selection={selection} title={t('display.initial')} onMessage={show} />;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  );
}

function OperationLinkTo({ number }: { number: string }) {
  return (
    <Link to={operationLink(number)} className="underline underline-offset-2 hover:text-ink">
      {number}
    </Link>
  );
}

const itemColumns: readonly FieldColumnSpec<AdjustmentItem>[] = [
  { field: itemField, value: (row) => row.item_number },
  { field: adjustmentStatusField, value: (row) => row.status },
  { field: skuField, value: (row) => row.sku },
  { field: productNameField, value: (row) => row.product_name },
  { field: locationField, value: (row) => row.location_code },
  { field: quantityField, value: (row) => row.quantity },
  { field: baseUomField, value: (row) => row.base_uom_code },
  { field: approvalThresholdField, value: (row) => row.approval_threshold },
  {
    field: operationField,
    value: (row) => row.operation_number,
    overrides: { cell: (row) => (row.operation_number === null ? null : <OperationLinkTo number={row.operation_number} />) },
  },
  { field: decidedByField, value: (row) => row.decided_by_username },
  { field: decidedAtField, value: (row) => row.decided_at },
  { field: decisionNotesField, value: (row) => row.decision_notes },
];

function AdjustmentDetail({ adjustment, onBack }: { adjustment: Adjustment; onBack: () => void }) {
  const { t } = useTranslation('adjustments');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();

  useTransactionActions({ back: onBack });

  const columns = useFieldColumns(itemColumns);
  const source = useMemo(() => ({ kind: 'local' as const, rows: adjustment.items }), [adjustment.items]);
  const label = (id: string) => tFields(`${id}.label`);

  return (
    <div className="grid max-w-6xl gap-3">
      <FormSection title={t('display.header')}>
        <dl className="grid grid-cols-[minmax(8rem,12rem)_1fr] gap-x-4 gap-y-1.5">
          <Row label={label(adjustmentField.id)}>{adjustment.number}</Row>
          <Row label={label(warehouseField.id)}>{adjustment.warehouse_code ?? adjustment.warehouse_id}</Row>
          <Row label={label(adjustmentDirectionField.id)}>{adjustmentDirectionField.format?.(adjustment.direction, tFields)}</Row>
          <Row label={label(adjustmentReasonField.id)}>{adjustmentReasonField.format?.(adjustment.reason_code, tFields)}</Row>
          <Row label={label(requesterField.id)}>{adjustment.created_by_username ?? adjustment.created_by}</Row>
          <Row label={label(requestedAtField.id)}>{formatDateTime(adjustment.created_at)}</Row>
          {adjustment.notes !== null && adjustment.notes !== '' && <Row label={t('display.notes')}>{adjustment.notes}</Row>}
        </dl>
      </FormSection>

      <DataGrid
        label={t('display.items')}
        columns={columns}
        source={source}
        rowKey={(row) => String(row.item_number)}
        exportName={`ajuste-${adjustment.number}`}
        onMessage={show}
      />
    </div>
  );
}
