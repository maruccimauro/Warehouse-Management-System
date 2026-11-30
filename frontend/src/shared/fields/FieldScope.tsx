import { use, useMemo, type ReactNode } from 'react';
import { FieldScopeContext, type FieldScopeValues } from './fieldScopeContext';

// Contexto de los campos dependientes (regla de diseño de pantallas, punto 3): un campo del
// diccionario lee de acá los valores de los campos de los que depende. Lo ponen solos el
// formulario de transacción y la pantalla de selección con sus valores; una pantalla lo
// agrega a mano solo para un valor que no es un campo (el depósito de la ficha de una
// ubicación) o para una fila de grilla. Un proveedor anidado suma sus valores a los de afuera
// y los pisa si repiten el identificador: la fila ve su ubicación y el depósito del documento.
export function FieldScopeProvider({ values, children }: { values: FieldScopeValues; children: ReactNode }) {
  const outer = use(FieldScopeContext);
  const merged = useMemo(() => ({ ...outer, ...values }), [outer, values]);

  return <FieldScopeContext value={merged}>{children}</FieldScopeContext>;
}
