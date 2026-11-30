import type { SelectOption } from '@/shared/api/listing';
import { patternWildcard } from '@/shared/ui/selection/selection';

// Evalúa en el cliente un criterio de selección sobre un código, con la semántica del backend
// (FilterMode::Selection): (I1 O I2 O ...) Y NO (E1 O E2 O ...); sin entradas I, todo lo que no
// excluyan las E. Sirve para resolver qué filas de una lista chica (los depósitos visibles)
// abarca un criterio, como los depósitos cuyas zonas ofrece el F4. Compara sin distinguir
// mayúsculas y en orden de código, que para códigos de depósito coincide con el de la base.
export function matchesSelection(value: string, entries: readonly SelectOption[]): boolean {
  const includes = entries.filter((entry) => entry.sign === 'I');
  const excludes = entries.filter((entry) => entry.sign === 'E');
  const text = value.toUpperCase();

  if (includes.length > 0 && !includes.some((entry) => matchesEntry(text, entry))) {
    return false;
  }

  return !excludes.some((entry) => matchesEntry(text, entry));
}

function matchesEntry(text: string, entry: SelectOption): boolean {
  const low = entry.low.toUpperCase();
  const high = (entry.high ?? '').toUpperCase();

  switch (entry.option) {
    case 'EQ':
      return text === low;
    case 'NE':
      return text !== low;
    case 'GT':
      return text > low;
    case 'GE':
      return text >= low;
    case 'LT':
      return text < low;
    case 'LE':
      return text <= low;
    case 'BT':
      return text >= low && text <= high;
    case 'NB':
      return text < low || text > high;
    case 'CP':
      return patternOf(low).test(text);
    case 'NP':
      return !patternOf(low).test(text);
  }
}

function patternOf(pattern: string): RegExp {
  const escaped = pattern
    .split(patternWildcard)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');

  return new RegExp(`^${escaped}$`, 'i');
}
