import { createContext, use, useMemo } from 'react';
import type { SelectOption } from '@/shared/api/listing';
import { patternWildcard } from '@/shared/ui/selection/selection';

// Valores de los campos de una pantalla o de una fila, por identificador del diccionario
// ('warehouse', 'zone'): texto en un parámetro o un formulario, entradas en un criterio de
// selección. Un formulario aporta todos sus valores (también los que no son campos del
// diccionario, como las posiciones); solo se leen los que alguien declara como dependencia.
export type FieldScopeValues = Readonly<Record<string, unknown>>;

export const FieldScopeContext = createContext<FieldScopeValues>({});

// Entradas de selección de un campo hermano. Un texto es una entrada EQ (CP si tiene *), en
// mayúsculas porque las dependencias son códigos; sin valor, ninguna entrada. Las entradas
// vacías de un criterio (la fila nueva del diálogo de selección múltiple) se descartan.
export function scopeEntries(value: unknown): readonly SelectOption[] {
  if (typeof value === 'string') {
    const text = value.trim().toUpperCase();

    if (text === '') {
      return [];
    }

    return [{ sign: 'I', option: text.includes(patternWildcard) ? 'CP' : 'EQ', low: text }];
  }

  if (!Array.isArray(value)) {
    return [];
  }

  return (value as unknown[])
    .filter((entry): entry is SelectOption => typeof entry === 'object' && entry !== null && typeof (entry as SelectOption).low === 'string')
    .filter((entry) => entry.low.trim() !== '' || (entry.high ?? '').trim() !== '')
    .map((entry) => {
      const low = entry.low.trim().toUpperCase();
      const pattern = low.includes(patternWildcard);
      const option = pattern && entry.option === 'EQ' ? 'CP' : pattern && entry.option === 'NE' ? 'NP' : entry.option;

      return { ...entry, option, low, high: entry.high?.trim().toUpperCase() };
    });
}

// Entradas de cada campo del que depende uno del diccionario, y una clave que cambia solo
// cuando cambian esos valores (para vaciar el campo o volver a leer sus filas).
export function useFieldDependencies(ids: readonly string[]): { entries: Readonly<Record<string, readonly SelectOption[]>>; key: string } {
  const scope = use(FieldScopeContext);
  const key = JSON.stringify(ids.map((id) => scopeEntries(scope[id])));
  const idsKey = ids.join('|');

  // La clave resume los valores: las entradas se recalculan solo cuando ella cambia.
  const entries = useMemo(() => {
    const parsed = JSON.parse(key) as SelectOption[][];

    return Object.fromEntries(idsKey.split('|').map((id, index) => [id, parsed[index] ?? []]));
  }, [key, idsKey]);

  return { entries, key };
}
