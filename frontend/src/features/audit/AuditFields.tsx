import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SearchHelpField } from '@/shared/ui/searchHelp/SearchHelpField';
import type { SearchHelp } from '@/shared/ui/searchHelp/searchHelpTypes';
import type { SelectionInputProps } from '@/shared/ui/selection/selectionTypes';
import { auditActions, auditEntities } from './auditApi';
import { useAuditActionLabel, useAuditEntityLabel } from './auditValues';

interface CodeRow {
  code: string;
  label: string;
}

// F4 local sobre una lista fija de códigos con su texto. Se acepta el código o el texto, sin
// distinguir mayúsculas; en un criterio de selección vale además un patrón (user.*).
function useCodeSearchHelp(
  codes: readonly string[],
  labelOf: (code: string) => string,
  texts: {
    title: string;
    code: string;
    name: string;
    invalid: (value: string) => string;
    exportName: string;
  },
): SearchHelp<CodeRow> {
  return useMemo(() => {
    const rows = codes.map((code) => ({ code, label: labelOf(code) }));
    const byText = new Map(rows.flatMap((row) => [[row.code, row.code] as const, [row.label.toLocaleLowerCase('es'), row.code] as const]));

    return {
      title: texts.title,
      columns: [
        { id: 'code', header: texts.code, value: (row) => row.code },
        { id: 'label', header: texts.name, value: (row) => row.label },
      ],
      source: { kind: 'local', rows },
      criteria: ['code', 'label'],
      valueOf: (row) => row.code,
      descriptionOf: (row) => row.label,
      normalize: (text) => byText.get(text.trim().toLocaleLowerCase('es')) ?? text.trim().toLowerCase(),
      invalidMessage: texts.invalid,
      exportName: texts.exportName,
    };
  }, [codes, labelOf, texts]);
}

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
