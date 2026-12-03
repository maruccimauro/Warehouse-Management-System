import { useMemo } from 'react';
import type { SearchHelp } from './searchHelpTypes';

export interface CodeRow {
  code: string;
  label: string;
}

export interface CodeSearchHelpTexts {
  title: string;
  code: string;
  name: string;
  invalid: (value: string) => string;
  exportName: string;
}

// F4 local sobre una lista fija de códigos con su texto (acciones de la auditoría, estados de
// una posición de ajuste). Se acepta el código o el texto, sin distinguir mayúsculas; en un
// criterio de selección vale además un patrón (user.*).
export function useCodeSearchHelp(codes: readonly string[], labelOf: (code: string) => string, texts: CodeSearchHelpTexts): SearchHelp<CodeRow> {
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
