import { useMemo, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import type { GridColumn, GridColumnType, GridValue } from '@/shared/ui/grid/gridTypes';
import type { SelectionInputProps } from '@/shared/ui/selection/selectionTypes';

// Diccionario de campos (regla de diseño de pantallas, punto 2; ADR-016): cada dato de la
// interfaz se define una sola vez, como el elemento de datos de SAP, y las pantallas, las
// pantallas de selección, las grillas y las listas de los F4 se refieren a él. La etiqueta y el
// título de columna salen del namespace `fields` (`<id>.label` y `<id>.column`).
export interface FieldDefinition {
  // Identificador del dato y nombre que lleva en las pantallas ('warehouse', 'zone'): los
  // campos dependientes buscan a sus hermanos por este nombre.
  id: string;
  type?: GridColumnType;
  // Campo con F4 y verificación del valor. Sin él, una entrada de texto.
  control?: ComponentType<SelectionInputProps>;
  // Normalización de lo escrito (mayúsculas en los códigos), cuando el campo no tiene control.
  normalize?: (text: string) => string;
  // Campos de la misma pantalla o fila de los que depende: su control los lee del contexto
  // (FieldScopeProvider) para filtrar su F4 y su verificación y para habilitarse.
  dependsOn?: readonly string[];
  // Texto que muestra y exporta la columna, cuando no es el valor formateado por tipo (la
  // etiqueta traducida de un estado).
  format?: FieldFormat;
  // Admite total y subtotal en la grilla.
  summable?: boolean;
}

type FieldsT = (key: string, options?: Record<string, unknown>) => string;

export type FieldFormat = (value: GridValue, t: FieldsT) => string;

export interface FieldColumnSpec<TData> {
  field: FieldDefinition;
  value: (row: TData) => GridValue;
  // Excepciones puntuales de la pantalla (otro título, una celda propia, filtro del backend).
  overrides?: Partial<Omit<GridColumn<TData>, 'value'>>;
}

// Columnas de una grilla o de un F4 armadas desde el diccionario: la pantalla da los datos en
// su orden y cómo leer cada uno de su fila; el título, el tipo, el formato y la suma salen de
// la definición. specs tiene que ser estable (useMemo), como las columnas de DataGrid.
export function useFieldColumns<TData>(specs: readonly FieldColumnSpec<TData>[]): GridColumn<TData>[] {
  const { t } = useTranslation('fields');

  return useMemo(() => fieldColumns(specs, t as unknown as FieldsT), [specs, t]);
}

export function fieldColumns<TData>(specs: readonly FieldColumnSpec<TData>[], t: FieldsT): GridColumn<TData>[] {
  return specs.map(({ field, value, overrides }) => {
    const format = field.format;

    return {
      id: field.id,
      header: t(`${field.id}.column`),
      value,
      ...(field.type === undefined ? {} : { type: field.type }),
      ...(format === undefined ? {} : { format: (cell: GridValue) => format(cell, t) }),
      ...(field.summable === true ? { summable: true } : {}),
      ...overrides,
    };
  });
}

// Etiqueta del campo en una pantalla de selección o un formulario.
export function useFieldLabel(field: FieldDefinition): string {
  const { t } = useTranslation('fields');

  return (t as unknown as FieldsT)(`${field.id}.label`);
}
