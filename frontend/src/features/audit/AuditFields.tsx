import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SearchHelpField } from '@/shared/ui/searchHelp/SearchHelpField';
import { useCodeSearchHelp } from '@/shared/ui/searchHelp/useCodeSearchHelp';
import type { SelectionInputProps } from '@/shared/ui/selection/selectionTypes';
import { auditActions, auditEntities } from './auditApi';
import { useAuditActionLabel, useAuditEntityLabel } from './auditValues';

// Acción registrada (location.blocked), con F4 de las acciones que el sistema audita.
export function AuditActionField(props: SelectionInputProps) {
  const { t } = useTranslation('audit');
  const labelOf = useAuditActionLabel();
  const texts = useMemo(
    () => ({
      title: t('actionHelp.title'),
      code: t('actionHelp.code'),
      name: t('actionHelp.name'),
      invalid: (action: string) => t('actionHelp.invalid', { action }),
      exportName: 'acciones',
    }),
    [t],
  );

  return <SearchHelpField {...props} searchHelp={useCodeSearchHelp(auditActions, labelOf, texts)} />;
}

// Tipo de entidad del registro (location), con F4 de las entidades que el sistema audita.
export function AuditEntityField(props: SelectionInputProps) {
  const { t } = useTranslation('audit');
  const labelOf = useAuditEntityLabel();
  const texts = useMemo(
    () => ({
      title: t('entityHelp.title'),
      code: t('entityHelp.code'),
      name: t('entityHelp.name'),
      invalid: (entity: string) => t('entityHelp.invalid', { entity }),
      exportName: 'entidades',
    }),
    [t],
  );

  return <SearchHelpField {...props} searchHelp={useCodeSearchHelp(auditEntities, labelOf, texts)} />;
}
