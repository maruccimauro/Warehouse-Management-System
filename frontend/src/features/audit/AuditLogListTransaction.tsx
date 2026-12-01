import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { useScreenContext } from '@/app/shell/useScreenContext';
import { operationField } from '@/features/inventory/inventoryFieldDefinitions';
import { operationLink } from '@/features/inventory/movementApi';
import { userField } from '@/features/users/userFieldDefinitions';
import { useDefaultWarehouse } from '@/features/warehouses/useDefaultWarehouse';
import { warehouseField } from '@/features/warehouses/warehouseFieldDefinitions';
import type { ListFilterValue, SelectOption } from '@/shared/api/listing';
import { selectionField, sortableBy, unfiltered, useFieldColumns, useFieldsTranslation, type FieldColumnSpec } from '@/shared/fields/fieldDefinition';
import { formatDateTime } from '@/shared/format/format';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridSort, GridSource } from '@/shared/ui/grid/gridTypes';
import { FormSection } from '@/shared/ui/form/FormSection';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { selectionFilters } from '@/shared/ui/selection/selection';
import type { SelectionField, SelectionValues } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';
import { auditQueryKey, auditValueRows, fetchAuditLogs, type AuditLog, type AuditValueRow } from './auditApi';
import {
  auditActionField,
  auditAttributeField,
  auditEntityField,
  auditObjectField,
  occurredAtField,
  valueAfterField,
  valueBeforeField,
  valueChangedField,
} from './auditFieldDefinitions';
import { useAuditActionLabel, useAuditEntityLabel } from './auditValues';

const newestFirst: GridSort = { columnId: 'occurredAt', desc: true };

// SCU3: lista de auditoría (E3.22), en Logística ▸ Inventario junto a MB51 (A9). Pantalla de
// selección con depósito (parte del LGN), usuario, acción, entidad y fecha; con F8, la grilla en
// modo cursor del registro más reciente al más antiguo, sin total, con lo que el alcance del
// usuario permite ver (el backend decide). Doble clic o Enter en un registro abre su detalle:
// los valores antes y después campo por campo, la IP y el identificador de la petición, que no
// van en la grilla (A10). F3 vuelve del detalle a la lista sin perder la página, y de la lista
// a la selección.
export function AuditLogListTransaction() {
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const defaultWarehouse = useDefaultWarehouse();
  const [values, setValues] = useState<SelectionValues>();
  useScreenContext(values === undefined ? 'selection' : 'list');

  const fields = useMemo(
    (): SelectionField[] => [
      selectionField(warehouseField, tFields, {
        kind: 'selectOptions',
        filter: 'warehouse_code',
      }),
      selectionField(userField, tFields, {
        kind: 'selectOptions',
        filter: 'username',
      }),
      selectionField(auditActionField, tFields, {
        kind: 'selectOptions',
        filter: 'action',
      }),
      selectionField(auditEntityField, tFields, {
        kind: 'selectOptions',
        filter: 'auditable_type',
      }),
      selectionField(occurredAtField, tFields, {
        kind: 'selectOptions',
        filter: 'occurred_at',
        type: 'date',
      }),
    ],
    [tFields],
  );

  const initialWarehouse: SelectOption[] = defaultWarehouse === undefined ? [] : [{ sign: 'I', option: 'EQ', low: defaultWarehouse }];
  const selection = useSelectionScreen(fields, { warehouse: initialWarehouse });

  const execute = () => {
    const validated = selection.validate(show);

    if (validated !== undefined) {
      setValues(validated);
    }
  };

  const filters = useMemo(
    (): Record<string, ListFilterValue> | undefined => (values === undefined ? undefined : selectionFilters(fields, values)),
    [values, fields],
  );

  if (filters === undefined) {
    return <AuditSelection selection={selection} onExecute={execute} />;
  }

  return (
    <AuditResult
      filters={filters}
      onBack={() => {
        setValues(undefined);
      }}
    />
  );
}

function AuditSelection({ selection, onExecute }: { selection: ReturnType<typeof useSelectionScreen>; onExecute: () => void }) {
  const { t } = useTranslation('audit');
  const { show } = useStatusBar();

  useTransactionActions({ execute: onExecute });

  return (
    <div className="grid gap-3">
      <SelectionScreen selection={selection} title={t('list.selection')} onMessage={show} />
      <InfoNotice>{t('list.hint')}</InfoNotice>
    </div>
  );
}

function OperationLinkTo({ number }: { number: string }) {
  return (
    <Link to={operationLink(number)} className="underline underline-offset-2 hover:text-ink">
      {number}
    </Link>
  );
}

// Los criterios se acotan en la pantalla de selección; la auditoría ordena solo por fecha. La
// operación enlaza a su visualización.
const auditColumns: readonly FieldColumnSpec<AuditLog>[] = [
  {
    field: occurredAtField,
    value: (row) => row.occurred_at,
    overrides: sortableBy('occurred_at'),
  },
  {
    field: warehouseField,
    value: (row) => row.warehouse_code,
    overrides: unfiltered,
  },
  { field: userField, value: (row) => row.username, overrides: unfiltered },
  {
    field: auditActionField,
    value: (row) => row.action,
    overrides: unfiltered,
  },
  {
    field: auditEntityField,
    value: (row) => row.auditable_type,
    overrides: unfiltered,
  },
  {
    field: auditObjectField,
    value: (row) => row.auditable_key,
    overrides: unfiltered,
  },
  {
    field: operationField,
    value: (row) => row.operation_number,
    overrides: {
      filter: false,
      cell: (row) => (row.operation_number === null ? null : <OperationLinkTo number={row.operation_number} />),
    },
  },
];

function AuditResult({ filters, onBack }: { filters: Record<string, ListFilterValue>; onBack: () => void }) {
  const { t } = useTranslation('audit');
  const { show } = useStatusBar();
  const [detail, setDetail] = useState<AuditLog>();
  useScreenContext(detail === undefined ? 'list' : 'detail');

  useTransactionActions({
    back: () => {
      if (detail === undefined) {
        onBack();
      } else {
        setDetail(undefined);
      }
    },
  });

  const columns = useFieldColumns(auditColumns);

  const source = useMemo(
    (): GridSource<AuditLog> => ({
      kind: 'cursor',
      queryKey: [...auditQueryKey, filters],
      fetchPage: (params, signal) => fetchAuditLogs({ ...params, filters: { ...params.filters, ...filters } }, signal),
    }),
    [filters],
  );

  const exportName = 'auditoria';

  // La lista queda montada y oculta mientras se ve el detalle: F3 vuelve a la misma página.
  return (
    <>
      <div hidden={detail !== undefined}>
        <DataGrid
          label={t('list.title')}
          columns={columns}
          source={source}
          rowKey={(row) => row.id}
          exportName={exportName}
          onMessage={show}
          initialSort={newestFirst}
          onRowActivate={setDetail}
        />
      </div>
      {detail !== undefined && <AuditDetail log={detail} />}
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

// Valor grabado como texto: las listas separadas por coma y los valores lógicos como Sí o No.
function useAuditValueText() {
  const { t } = useTranslation('audit');

  return useCallback(
    (value: unknown): string => {
      if (value === null || value === undefined) {
        return '';
      }

      if (typeof value === 'boolean') {
        return t(value ? 'values.true' : 'values.false');
      }

      if (Array.isArray(value)) {
        return value.map((item: unknown) => (typeof item === 'string' ? item : JSON.stringify(item))).join(', ');
      }

      return typeof value === 'string' ? value : JSON.stringify(value);
    },
    [t],
  );
}

function AuditDetail({ log }: { log: AuditLog }) {
  const { t } = useTranslation('audit');
  const tFields = useFieldsTranslation();
  const { show } = useStatusBar();
  const actionLabel = useAuditActionLabel();
  const entityLabel = useAuditEntityLabel();
  const valueText = useAuditValueText();

  const valueColumns = useMemo(
    (): readonly FieldColumnSpec<AuditValueRow>[] => [
      {
        field: auditAttributeField,
        value: (row) => row.attribute,
        overrides: {
          format: (value) => (typeof value === 'string' ? t(`attributes.${value}`, { defaultValue: value }) : ''),
        },
      },
      { field: valueBeforeField, value: (row) => valueText(row.before) },
      { field: valueAfterField, value: (row) => valueText(row.after) },
      {
        field: valueChangedField,
        value: (row) => (row.changed ? t('detail.changed') : ''),
      },
    ],
    [t, valueText],
  );
  const columns = useFieldColumns(valueColumns);
  const rows = useMemo(() => auditValueRows(log), [log]);
  const source = useMemo((): GridSource<AuditValueRow> => ({ kind: 'local', rows }), [rows]);

  const labels = {
    occurredAt: tFields('occurredAt.column'),
    user: tFields('user.label'),
    warehouse: tFields('warehouse.label'),
    action: tFields('auditAction.label'),
    entity: tFields('auditEntity.label'),
    object: tFields('auditObject.label'),
    operation: tFields('operation.label'),
  };

  return (
    <div className="grid max-w-6xl gap-3">
      <FormSection title={t('detail.record')}>
        <dl className="grid grid-cols-[minmax(8rem,14rem)_1fr] gap-x-4 gap-y-1.5">
          <Row label={labels.occurredAt}>{formatDateTime(log.occurred_at)}</Row>
          <Row label={labels.user}>{log.username ?? ''}</Row>
          <Row label={labels.warehouse}>{log.warehouse_code ?? ''}</Row>
          <Row label={labels.action}>{actionLabel(log.action)}</Row>
          <Row label={labels.entity}>{entityLabel(log.auditable_type)}</Row>
          <Row label={labels.object}>{log.auditable_key}</Row>
          {log.operation_number !== null && (
            <Row label={labels.operation}>
              <OperationLinkTo number={log.operation_number} />
            </Row>
          )}
          <Row label={t('detail.ip')}>{log.ip ?? ''}</Row>
          <Row label={t('detail.requestId')}>{log.request_id ?? ''}</Row>
        </dl>
      </FormSection>

      {rows.length === 0 ? (
        <InfoNotice>{t('detail.noValues')}</InfoNotice>
      ) : (
        <DataGrid
          label={t('detail.values')}
          columns={columns}
          source={source}
          rowKey={(row) => row.attribute}
          exportName={`auditoria-${String(log.id)}`}
          onMessage={show}
        />
      )}
    </div>
  );
}
