import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { StatusMessageError, errorMessage, useStatusBar, type StatusMessage } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { useAuthenticatedUser } from '@/features/auth/useAuthenticatedUser';
import { baseUomField, productNameField, skuField } from '@/features/catalog/catalogFieldDefinitions';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { locationField, warehouseField } from '@/features/warehouses/warehouseFieldDefinitions';
import { ApiError } from '@/shared/api/ApiError';
import { isOutcomeUnknown, UnconfirmedSubmissionChanged, useIdempotentDocument } from '@/shared/api/idempotency';
import type { ListFilterValue, SelectOption } from '@/shared/api/listing';
import { problemMessage } from '@/shared/errors/problemMessage';
import { selectionField, sortableBy, unfiltered, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { ApplicationToolbar, type ApplicationAction } from '@/shared/ui/ApplicationToolbar';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSource } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { AdjustmentStatusField } from './AdjustmentStatusField';
import {
  adjustmentLink,
  adjustmentLinkParams,
  adjustmentsQueryKey,
  approveAdjustmentItems,
  fetchAdjustmentRequests,
  normalizeAdjustmentNumber,
  rejectAdjustmentItems,
  type Adjustment,
  type AdjustmentRequest,
} from './adjustmentApi';
import {
  adjustmentDirectionField,
  adjustmentField,
  adjustmentReasonField,
  adjustmentStatusField,
  approvalThresholdField,
  availableField,
  decidedAtField,
  decidedByField,
  decisionNotesField,
  itemField,
  operationField,
  quantityField,
  requestedAtField,
  requesterField,
} from './inventoryFieldDefinitions';
import { formatItemNumber } from './itemNumbers';
import { ledgerQueryKey, operationLink } from './movementApi';
import { stocksQueryKey } from './stockApi';

// Permiso de las acciones de control de la pantalla (A11 de E3.24): abrirla y consultar no lo pide.
const approvePermission = 'inventory.adjust.approve';

type Decision = 'approve' | 'reject';

function single(value: string): SelectOption[] {
  return [{ sign: 'I', option: 'EQ', low: value }];
}

const pendingOnly = single('pending');

// MB121: lista de solicitudes de ajuste (E3.24). Pantalla de selección con depósito, estado
// (Pendiente de entrada), artículo, solicitante y documento; con F8, una fila por posición que
// pasó por aprobación (las contabilizadas al crear el documento no son solicitudes, D3), con el
// disponible actual de su ubicación. La abre cualquier sesión dentro de su alcance de consulta;
// Aprobar y Rechazar aparecen con inventory.adjust.approve (A11) y deciden posiciones de un mismo
// documento en una sola acción, todo o nada (D1, D13). El aviso de la bandeja la abre con el
// documento y sus posiciones pendientes, sin pasar por la selección (D2). Doble clic abre el
// documento en MB123.
export function AdjustmentRequestListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const defaultWarehouse = useDefaultWarehouse();
  const [searchParams, setSearchParams] = useSearchParams();
  const linked = searchParams.get(adjustmentLinkParams.adjustment);
  const linkedNumber = linked === null ? undefined : normalizeAdjustmentNumber(linked);
  const [values, setValues] = useState<SelectionValues>();
  // Criterios del aviso de la bandeja: el documento y sus posiciones pendientes, sin pasar por la
  // pantalla de selección.
  const [linkedFilters, setLinkedFilters] = useState<Record<string, ListFilterValue> | undefined>(
    linkedNumber === undefined ? undefined : { adjustment_number: single(linkedNumber), status: pendingOnly },
  );
  useScreenContext(values === undefined && linkedFilters === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(warehouseField, tFields, { kind: 'selectOptions', filter: 'warehouse_code' }),
      selectionField(adjustmentStatusField, tFields, { kind: 'selectOptions', filter: 'status', as: AdjustmentStatusField }),
      selectionField(skuField, tFields, { kind: 'selectOptions' }),
      selectionField(requesterField, tFields, { kind: 'selectOptions', filter: 'username' }),
      selectionField(adjustmentField, tFields, { kind: 'selectOptions', filter: 'adjustment_number', type: 'integer' }),
    ],
    [tFields],
  );

  const selection = useSelectionScreen(
    fields,
    linkedNumber === undefined
      ? { warehouse: defaultWarehouse === undefined ? [] : single(defaultWarehouse), adjustmentStatus: pendingOnly }
      : { adjustment: single(linkedNumber), adjustmentStatus: pendingOnly },
  );

  // Abierta desde el aviso de la bandeja: quita el parámetro para que F3 vuelva a una pantalla
  // de selección normal, con el documento cargado.
  useEffect(() => {
    if (linked !== null) {
      setSearchParams({}, { replace: true });
    }
  }, [linked, setSearchParams]);

  const execute = () => {
    const validated = selection.validate(show);

    if (validated !== undefined) {
      setValues(validated);
    }
  };

  const filters = useMemo((): Record<string, ListFilterValue> | undefined => {
    if (values === undefined) {
      return linkedFilters;
    }

    const criteria = selectionFilters(fields, values);

    // Sin criterio de estado, todas las solicitudes: el servidor sin el parámetro lista solo las
    // pendientes.
    return 'status' in criteria ? criteria : { ...criteria, status: '' };
  }, [values, linkedFilters, fields]);

  if (filters === undefined) {
    return <RequestSelection selection={selection} onExecute={execute} />;
  }

  return (
    <RequestResult
      filters={filters}
      onBack={() => {
        setValues(undefined);
        setLinkedFilters(undefined);
      }}
    />
  );
}

function RequestSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('adjustments');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('requests.selection')} onMessage={show} />
      <InfoNotice>{t('requests.hint')}</InfoNotice>
    </div>
  );
}

function DocumentLink({ number }: { number: string }) {
  return (
    <Link to={adjustmentLink(number)} className="underline underline-offset-2 hover:text-ink">
      {number}
    </Link>
  );
}

const requestColumns: readonly FieldColumnSpec<AdjustmentRequest>[] = [
  {
    field: adjustmentField,
    value: (row) => row.adjustment_number,
    overrides: { ...sortableBy('adjustment_number'), cell: (row) => <DocumentLink number={row.adjustment_number} /> },
  },
  { field: itemField, value: (row) => row.item_number, overrides: unfiltered },
  { field: adjustmentStatusField, value: (row) => row.status, overrides: unfiltered },
  { field: warehouseField, value: (row) => row.warehouse_code, overrides: unfiltered },
  { field: adjustmentDirectionField, value: (row) => row.direction, overrides: unfiltered },
  { field: adjustmentReasonField, value: (row) => row.reason_code, overrides: unfiltered },
  { field: skuField, value: (row) => row.sku, overrides: unfiltered },
  { field: productNameField, value: (row) => row.product_name, overrides: unfiltered },
  { field: locationField, value: (row) => row.location_code, overrides: unfiltered },
  { field: quantityField, value: (row) => row.quantity, overrides: unfiltered },
  { field: availableField, value: (row) => row.quantity_available, overrides: unfiltered },
  { field: baseUomField, value: (row) => row.base_uom_code, overrides: unfiltered },
  { field: approvalThresholdField, value: (row) => row.approval_threshold, overrides: unfiltered },
  { field: requesterField, value: (row) => row.created_by_username, overrides: unfiltered },
  { field: requestedAtField, value: (row) => row.created_at, overrides: sortableBy('created_at') },
  { field: decidedByField, value: (row) => row.decided_by_username, overrides: unfiltered },
  { field: decidedAtField, value: (row) => row.decided_at, overrides: unfiltered },
  { field: decisionNotesField, value: (row) => row.decision_notes, overrides: unfiltered },
  {
    field: operationField,
    value: (row) => row.operation_number,
    overrides: {
      ...unfiltered,
      cell: (row) =>
        row.operation_number === null ? null : (
          <Link to={operationLink(row.operation_number)} className="underline underline-offset-2 hover:text-ink">
            {row.operation_number}
          </Link>
        ),
    },
  },
];

function rowKey(row: AdjustmentRequest): string {
  return `${String(row.adjustment_id)}-${String(row.item_number)}`;
}

function sameRows(a: readonly AdjustmentRequest[], b: readonly AdjustmentRequest[]): boolean {
  return a.length === b.length && a.every((row, index) => rowKey(row) === (b[index] === undefined ? '' : rowKey(b[index])) && row.status === b[index]?.status);
}

function RequestResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('adjustments');
  const { t: tStock } = useTranslation('stockOperations');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthenticatedUser();
  const submission = useIdempotentDocument();
  const notesId = useId();
  const [selected, setSelected] = useState<AdjustmentRequest[]>([]);
  const [decision, setDecision] = useState<{ kind: Decision; rows: AdjustmentRequest[] }>();
  const [notes, setNotes] = useState('');
  const [sending, setSending] = useState(false);

  useTransactionActions({ back: onBack });

  const columns = useFieldColumns(requestColumns);

  const source = useMemo(
    (): GridSource<AdjustmentRequest> => ({
      kind: 'server',
      queryKey: [...adjustmentsQueryKey, 'requests', filters],
      fetchPage: (params, signal) => fetchAdjustmentRequests({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );

  // Controles del cliente antes de abrir el diálogo, con los mismos códigos que devolvería el
  // servidor: una acción decide posiciones pendientes de un solo documento, nunca propio.
  const check = (rows: readonly AdjustmentRequest[]): StatusMessage | undefined => {
    const [first] = rows;

    if (first === undefined) {
      return { type: 'E', text: t('requests.nothingSelected'), id: 'NOTHING_TO_DECIDE' };
    }

    if (rows.some((row) => row.adjustment_id !== first.adjustment_id)) {
      return { type: 'E', text: t('requests.severalDocuments'), id: 'ADJUSTMENT_ITEMS_FROM_SEVERAL_DOCUMENTS' };
    }

    const decided = rows.find((row) => row.status !== 'pending');

    if (decided !== undefined) {
      return {
        type: 'E',
        text: t('requests.notPending', { item: formatItemNumber(decided.item_number), number: decided.adjustment_number }),
        id: 'ADJUSTMENT_ITEM_NOT_PENDING',
      };
    }

    if (first.created_by === user.id) {
      return { type: 'E', text: t('requests.ownDocument', { number: first.adjustment_number }), id: 'SELF_APPROVAL_NOT_ALLOWED' };
    }

    return undefined;
  };

  const open = (kind: Decision) => {
    const problem = check(selected);

    if (problem !== undefined) {
      show(problem);

      return;
    }

    setNotes('');
    setDecision({ kind, rows: selected });
  };

  // Un rechazo del servidor deja todas las posiciones pendientes (todo o nada): el mensaje nombra
  // la posición que falló, si el error la indica.
  const failure = (error: unknown, number: string): StatusMessage => {
    if (error instanceof UnconfirmedSubmissionChanged) {
      return { type: 'E', text: tStock('messages.locked'), id: 'POSTING_RESULT_UNKNOWN' };
    }

    if (error instanceof ApiError && isOutcomeUnknown(error)) {
      return error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS'
        ? { type: 'E', text: tStock('messages.inProgress'), id: error.code }
        : { type: 'E', text: tStock('messages.resultUnknown'), id: 'POSTING_RESULT_UNKNOWN' };
    }

    if (error instanceof ApiError && typeof error.context?.['item'] === 'number') {
      return {
        type: 'E',
        text: t('requests.itemFailed', { item: formatItemNumber(error.context['item']), number, message: problemMessage(error) }),
        id: error.code,
      };
    }

    return errorMessage(error, t('requests.decisionFailed'));
  };

  const confirm = async () => {
    if (decision === undefined) {
      return;
    }

    const { kind, rows } = decision;
    const [first] = rows;

    setDecision(undefined);

    if (first === undefined) {
      return;
    }

    const items = rows.map((row) => row.item_number);
    const text = notes.trim();
    const body = kind === 'approve' ? { items, ...(text === '' ? {} : { notes: text }) } : { items, notes: text };

    setSending(true);

    try {
      const result: Adjustment = await submission.send(body, (key) =>
        kind === 'approve' ? approveAdjustmentItems(first.adjustment_id, body, key) : rejectAdjustmentItems(first.adjustment_id, { items, notes: text }, key),
      );

      const operation = result.items.find((item) => item.item_number === first.item_number)?.operation_number ?? '';

      show({
        type: 'S',
        text:
          kind === 'approve'
            ? t('requests.approved', { count: rows.length, number: result.number, operation })
            : t('requests.rejected', { count: rows.length, number: result.number }),
      });
      void queryClient.invalidateQueries({ queryKey: adjustmentsQueryKey });
      void queryClient.invalidateQueries({ queryKey: stocksQueryKey });
      void queryClient.invalidateQueries({ queryKey: ledgerQueryKey });
    } catch (error) {
      if (error instanceof StatusMessageError) {
        show(error.statusMessage);
      } else {
        show(failure(error, first.adjustment_number));
      }
    } finally {
      setSending(false);
    }
  };

  const canDecide = user.permissions.includes(approvePermission);
  const actions: ApplicationAction[] = canDecide
    ? [
        { id: 'approve', label: t('requests.approve'), disabled: sending, onClick: () => { open('approve'); } },
        { id: 'reject', label: t('requests.reject'), disabled: sending, onClick: () => { open('reject'); } },
      ]
    : [];

  const exportName = 'solicitudes-de-ajuste';
  const rows = decision?.rows ?? [];
  const number = rows[0]?.adjustment_number ?? '';
  const rejecting = decision?.kind === 'reject';

  return (
    <div className="grid gap-3">
      <ApplicationToolbar label={t('requests.toolbar')} actions={actions} />
      <DataGrid
        label={t('requests.title')}
        columns={columns}
        source={source}
        rowKey={rowKey}
        exportName={exportName}
        onMessage={show}
        selection={canDecide ? 'multiple' : 'none'}
        onSelectionChange={(next: AdjustmentRequest[]) => {
          setSelected((current) => (sameRows(current, next) ? current : next));
        }}
        onRowActivate={(row) => {
          void navigate(adjustmentLink(row.adjustment_number));
        }}
      />
      <ConfirmDialog
        open={decision !== undefined}
        size="wide"
        title={rejecting ? t('requests.rejectTitle') : t('requests.approveTitle')}
        message={rejecting ? t('requests.rejectConfirm', { count: rows.length, number }) : t('requests.approveConfirm', { count: rows.length, number })}
        confirmLabel={rejecting ? t('requests.reject') : t('requests.approve')}
        cancelLabel={t('requests.cancel')}
        confirmDisabled={rejecting && notes.trim() === ''}
        onConfirm={() => {
          void confirm();
        }}
        onCancel={() => {
          setDecision(undefined);
          show({ type: 'I', text: t('requests.cancelled') });
        }}
      >
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border">
              {[itemField, skuField, locationField, quantityField, availableField].map((field) => (
                <th key={field.id} scope="col" className="px-2 py-1 font-medium">
                  {tFields(`${field.id}.column`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                <td className="px-2 py-1">{formatItemNumber(row.item_number)}</td>
                <td className="px-2 py-1">{row.sku}</td>
                <td className="px-2 py-1">{row.location_code}</td>
                <td className="px-2 py-1 text-right">{row.quantity}</td>
                <td className="px-2 py-1 text-right">{row.quantity_available}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <label htmlFor={notesId} className="mt-3 block text-ink-muted">
          {tFields(`${decisionNotesField.id}.label`)}
          {rejecting ? ' *' : ''}
        </label>
        <textarea
          id={notesId}
          className="field-input mt-1 h-auto w-full py-1"
          rows={3}
          maxLength={500}
          required={rejecting}
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
          }}
        />
      </ConfirmDialog>
    </div>
  );
}
