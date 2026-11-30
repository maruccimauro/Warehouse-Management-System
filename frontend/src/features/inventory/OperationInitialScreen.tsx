import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useTransactionActions } from '@/app/shell/shellActions';
import { useStatusBar } from '@/app/shell/statusMessages';
import { SelectionScreen } from '@/shared/ui/selection/SelectionScreen';
import { parameterValue } from '@/shared/ui/selection/selection';
import type { SelectionField } from '@/shared/ui/selection/selectionTypes';
import { useSelectionScreen } from '@/shared/ui/selection/useSelectionScreen';

// Pantalla inicial de las transacciones que trabajan sobre una operación del libro: el número
// de operación, obligatorio, y F8 para continuar. La usan MB03 (visualizar) y MBST (revertir).
export function OperationInitialScreen({ title, initial, onContinue }: { title: string; initial: string; onContinue: (number: string) => void }) {
  const { t } = useTranslation('ledger');
  const { show } = useStatusBar();

  const fields = useMemo(
    (): SelectionField[] => [{ kind: 'parameter', id: 'operation', label: t('fields.operation'), required: true }],
    [t],
  );
  const selection = useSelectionScreen(fields, { operation: initial });

  useTransactionActions({
    execute: () => {
      const values = selection.validate(show);

      if (values !== undefined) {
        onContinue(parameterValue(values, 'operation'));
      }
    },
  });

  return <SelectionScreen selection={selection} title={title} onMessage={show} />;
}
