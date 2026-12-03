import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useFieldsTranslation } from '@/shared/fields/fieldDefinition';
import { SearchHelpField } from '@/shared/ui/searchHelp/SearchHelpField';
import { useCodeSearchHelp } from '@/shared/ui/searchHelp/useCodeSearchHelp';
import type { SelectionInputProps } from '@/shared/ui/selection/selectionTypes';
import { adjustmentRequestStatuses } from './adjustmentApi';

// Estado de una posición de ajuste como criterio de la lista de solicitudes (MB121), con F4 de
// los estados de una solicitud: pendiente, aprobada y rechazada.
export function AdjustmentStatusField(props: SelectionInputProps) {
  const { t } = useTranslation('adjustments');
  const tFields = useFieldsTranslation();
  const labelOf = useCallback((status: string) => tFields(`adjustmentStatus.values.${status}`), [tFields]);
  const texts = useMemo(
    () => ({
      title: t('statusHelp.title'),
      code: t('statusHelp.code'),
      name: t('statusHelp.name'),
      invalid: (status: string) => t('statusHelp.invalid', { status }),
      exportName: 'estados',
    }),
    [t],
  );

  return <SearchHelpField {...props} searchHelp={useCodeSearchHelp(adjustmentRequestStatuses, labelOf, texts)} />;
}
