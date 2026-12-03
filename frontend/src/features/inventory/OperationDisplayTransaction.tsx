import { useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useTransactionActions } from '@/app/shell/shellActions';
import { errorMessage, useStatusBar } from '@/app/shell/statusMessages';
import { useInitialScreenFlow } from '@/app/shell/useInitialScreenFlow';
import { useTransactionAccess } from '@/app/shell/useTransactionAccess';
import { formatDateTime } from '@/shared/format/format';
import { FormSection } from '@/shared/ui/form/FormSection';
import { ApplicationToolbar, type ApplicationAction } from '@/shared/ui/ApplicationToolbar';
import { DataGrid } from '@/shared/ui/grid/DataGrid';
import type { GridColumn } from '@/shared/ui/grid/gridTypes';
import { InfoNotice } from '@/shared/ui/InfoNotice';
import {
  fetchOperation,
  findOperationId,
  ledgerLinkParams,
  normalizeOperationNumber,
  operationLink,
  reversalLink,
  operationTypes,
  type Operation,
  type OperationLine,
} from './movementApi';
import { MovementCode } from './MovementCode';
import { OperationInitialScreen } from './OperationInitialScreen';
import { hasReversibleBalance, reversalPositions } from './reversalPositions';
import { formatItemNumber } from './itemNumbers';
import { adjustmentLink } from './adjustmentApi';

const reasons = ['damage', 'loss', 'found', 'correction', 'initial_load'] as const;

// MB03: visualizar operación (E3.16). Pantalla inicial con el número de operación; con F8, la
// cabecera (tipo, depósito, motivo, documento origen, operación que revierte, usuario y fecha),
// los movimientos con original, revertido y neto por línea, y las reversiones. La reversión es
// otra operación: el original no cambia y muestra cuánto se revirtió (DM-15). MB51 la abre con
// el número de la línea; los números de la operación revertida y de las reversiones abren la
// suya, y el documento de ajuste de origen abre MB123. Sin permiso propio: alcanza con el alcance de consulta (REG-005).
export function OperationDisplayTransaction() {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();
  const [searchParams, setSearchParams] = useSearchParams();
  const flow = useInitialScreenFlow((operation: Operation) => operation.number);

  const load = async (typed: string) => {
    const number = normalizeOperationNumber(typed);

    try {
      const id = /^\d{1,18}$/.test(number) ? await findOperationId(number) : undefined;

      if (id === undefined) {
        show({ type: 'E', text: t('operation.notFound', { number: typed.trim() }), id: 'OPERATION_NOT_FOUND' });

        return;
      }

      flow.open(await fetchOperation(id));
    } catch (error) {
      show(errorMessage(error, t('operation.loadFailed')));
    }
  };

  // Abierta desde un enlace (MB51 o el número de otra operación en esta misma pantalla): la lee
  // sin esperar F8 y quita el parámetro para que F3 vuelva a una pantalla inicial normal.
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
        title={t('operation.initial')}
        initial={flow.last ?? linked ?? ''}
        onContinue={(number) => {
          void load(number);
        }}
      />
    );
  }

  return <OperationDetail operation={flow.target} onBack={flow.close} />;
}

function OperationLinkTo({ number }: { number: string }) {
  return (
    <Link to={operationLink(number)} className="underline underline-offset-2 hover:text-ink">
      {number}
    </Link>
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

function OperationDetail({ operation, onBack }: { operation: Operation; onBack: () => void }) {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();
  const navigate = useNavigate();
  const { allowed } = useTransactionAccess();

  useTransactionActions({ back: onBack });

  // Revertir abre MBST con la operación cargada: solo con su permiso y si la operación se
  // revierte desde el libro y le queda saldo. MB03 solo navega; la reversión es de MBST.
  const actions: ApplicationAction[] =
    allowed('MBST') !== undefined && operation.reversible_from_ledger && hasReversibleBalance(reversalPositions(operation))
      ? [
          {
            id: 'reverse',
            label: t('operation.reverse'),
            onClick: () => {
              void navigate(reversalLink(operation.number));
            },
          },
        ]
      : [];

  const typeLabel = (operationTypes as readonly string[]).includes(operation.type)
    ? t(`operationTypes.${operation.type as (typeof operationTypes)[number]}`)
    : operation.type;
  const reason = operation.reason_code;
  const reasonLabel = reason === null ? undefined : (reasons as readonly string[]).includes(reason) ? t(`reasons.${reason as (typeof reasons)[number]}`) : reason;
  // El documento de ajuste abre su visualización (MB123); otro origen se muestra como texto.
  const reference: ReactNode =
    operation.reference_type === null ? undefined : operation.reference_type === 'stock_adjustment' && operation.reference_number != null ? (
      <Link to={adjustmentLink(operation.reference_number)} className="underline underline-offset-2 hover:text-ink">
        {t('referenceTypes.stock_adjustment', { number: operation.reference_number })}
      </Link>
    ) : (
      `${operation.reference_type} ${String(operation.reference_id)}`
    );

  const columns = useMemo(
    (): GridColumn<OperationLine>[] => [
      { id: 'item_number', header: t('fields.item'), value: (row) => row.item_number, format: (value) => formatItemNumber(Number(value)) },
      {
        id: 'movement_code',
        header: t('fields.movementCodeShort'),
        value: (row) => row.movement_code,
        format: (value) => String(value),
        cell: (row) => <MovementCode code={row.movement_code} />,
      },
      { id: 'movement_name', header: t('fields.movementName'), value: (row) => row.movement_name },
      { id: 'direction', header: t('fields.direction'), value: (row) => row.direction, format: (value) => t(`directions.${value === 'in' ? 'in' : 'out'}`) },
      { id: 'sku', header: t('fields.sku'), value: (row) => row.sku },
      { id: 'product_name', header: t('fields.productName'), value: (row) => row.product_name },
      { id: 'location_code', header: t('fields.location'), value: (row) => row.location_code },
      { id: 'original', header: t('fields.original'), value: (row) => Math.abs(row.delta), type: 'number', summable: true },
      { id: 'quantity_reversed', header: t('fields.reversed'), value: (row) => row.quantity_reversed, type: 'number', summable: true },
      { id: 'quantity_net', header: t('fields.net'), value: (row) => row.quantity_net, type: 'number', summable: true },
      { id: 'balance_after', header: t('fields.balanceAfter'), value: (row) => row.balance_after, type: 'number' },
    ],
    [t],
  );
  const source = useMemo(() => ({ kind: 'local' as const, rows: operation.movements }), [operation.movements]);

  return (
    <div className="grid max-w-6xl gap-3">
      <ApplicationToolbar label={t('operation.toolbar')} actions={actions} />
      <FormSection title={t('operation.header')}>
        <dl className="grid grid-cols-[minmax(8rem,12rem)_1fr] gap-x-4 gap-y-1.5">
          <Row label={t('fields.operation')}>{operation.number}</Row>
          <Row label={t('fields.operationType')}>{typeLabel}</Row>
          <Row label={t('fields.warehouse')}>{operation.warehouse_code ?? operation.warehouse_id}</Row>
          {reasonLabel !== undefined && <Row label={t('fields.reason')}>{reasonLabel}</Row>}
          {reference !== undefined && <Row label={t('fields.reference')}>{reference}</Row>}
          {operation.reverses_operation_number !== null && (
            <Row label={t('fields.reverses')}>
              <OperationLinkTo number={operation.reverses_operation_number} />
            </Row>
          )}
          <Row label={t('fields.user')}>{operation.performed_by_username ?? operation.performed_by}</Row>
          <Row label={t('fields.performedAt')}>{formatDateTime(operation.performed_at)}</Row>
          {operation.notes !== null && operation.notes !== '' && <Row label={t('fields.notes')}>{operation.notes}</Row>}
        </dl>
      </FormSection>

      <DataGrid
        label={t('operation.lines')}
        columns={columns}
        source={source}
        rowKey={(row) => row.id}
        exportName={`operacion-${operation.number}`}
        onMessage={show}
      />

      <FormSection title={t('operation.reversals')}>
        {operation.reversals.length === 0 ? (
          <InfoNotice>{t('operation.noReversals')}</InfoNotice>
        ) : (
          <ul className="grid gap-1">
            {operation.reversals.map((reversal) => (
              <li key={reversal.id}>
                <OperationLinkTo number={reversal.number} />
                <span className="text-ink-muted">
                  {' '}
                  {formatDateTime(reversal.performed_at)}, {reversal.performed_by_username ?? ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </FormSection>
    </div>
  );
}
