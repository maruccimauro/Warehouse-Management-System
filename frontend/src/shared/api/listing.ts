import { z } from 'zod';

// Convención de listados de la API (E2.10, ListRequest del backend): filter[campo]=valor,
// filter[campo][]=valor para selección múltiple, filter[campo][i][sign|option|low|high] para
// un criterio de pantalla de selección (E2.18), sort=campo o sort=-campo, page y per_page.
// Los campos admitidos son lista blanca del backend: uno no declarado responde 422.

export const maxPerPage = 200;

export interface ListSort {
  field: string;
  desc: boolean;
}

// Entrada de un criterio de pantalla de selección, como una fila de un SELECT-OPTIONS de SAP
// (FilterMode::Selection del backend). I incluye y E excluye; BT y NB llevan high. Las entradas
// I se combinan con O y las E se restan del resultado.
export type SelectionSign = 'I' | 'E';
// CP y NP comparan con un patrón en el que * es cualquier texto (solo en criterios de texto).
export type SelectionOptionCode = 'EQ' | 'NE' | 'GT' | 'GE' | 'LT' | 'LE' | 'BT' | 'NB' | 'CP' | 'NP';

export interface SelectOption {
  sign: SelectionSign;
  option: SelectionOptionCode;
  low: string;
  high?: string | undefined;
}

export function optionHasHigh(option: SelectionOptionCode): boolean {
  return option === 'BT' || option === 'NB';
}

export type ListFilterValue = string | readonly string[] | readonly SelectOption[];

export interface ListParams {
  page: number;
  perPage: number;
  sort?: ListSort | undefined;
  // Un valor para los filtros simples, una lista para los de selección múltiple y entradas
  // para los criterios de pantalla de selección.
  filters: Readonly<Record<string, ListFilterValue>>;
}

export interface ListPage<T> {
  items: T[];
  page: number;
  lastPage: number;
  perPage: number;
  total: number;
}

// Listado por cursor (usesCursor del backend): para lo que crece sin límite, como el libro de
// movimientos. En lugar de page lleva el cursor de la respuesta anterior; sin él es la primera
// página. La respuesta no tiene total ni última página: solo siguiente y anterior.
export interface CursorListParams extends Omit<ListParams, 'page'> {
  cursor?: string | undefined;
}

export interface CursorPage<T> {
  items: T[];
  perPage: number;
  nextCursor: string | null;
  prevCursor: string | null;
}

function appendFiltersAndSort(search: URLSearchParams, params: Pick<ListParams, 'filters' | 'sort'>): void {
  for (const [field, value] of Object.entries(params.filters)) {
    if (typeof value === 'string') {
      search.append(`filter[${field}]`, value);
    } else {
      value.forEach((item: string | SelectOption, index) => {
        if (typeof item === 'string') {
          search.append(`filter[${field}][]`, item);

          return;
        }

        const prefix = `filter[${field}][${String(index)}]`;

        search.append(`${prefix}[sign]`, item.sign);
        search.append(`${prefix}[option]`, item.option);
        search.append(`${prefix}[low]`, item.low);

        if (optionHasHigh(item.option) && item.high !== undefined) {
          search.append(`${prefix}[high]`, item.high);
        }
      });
    }
  }

  if (params.sort !== undefined) {
    search.set('sort', `${params.sort.desc ? '-' : ''}${params.sort.field}`);
  }
}

export function listSearchParams(params: ListParams): URLSearchParams {
  const search = new URLSearchParams();

  appendFiltersAndSort(search, params);
  search.set('page', String(params.page));
  search.set('per_page', String(params.perPage));

  return search;
}

export function listPath(path: string, params: ListParams): string {
  return `${path}?${listSearchParams(params).toString()}`;
}

export function cursorSearchParams(params: CursorListParams): URLSearchParams {
  const search = new URLSearchParams();

  appendFiltersAndSort(search, params);

  if (params.cursor !== undefined) {
    search.set('cursor', params.cursor);
  }

  search.set('per_page', String(params.perPage));

  return search;
}

export function cursorListPath(path: string, params: CursorListParams): string {
  return `${path}?${cursorSearchParams(params).toString()}`;
}

// Respuesta paginada de Laravel (paginate() con un API Resource): data, links y meta.
// Solo se valida lo que usa la grilla.
export function listPageSchema<S extends z.ZodType>(item: S) {
  return z
    .object({
      data: z.array(item),
      meta: z.object({
        current_page: z.number().int().min(1),
        last_page: z.number().int().min(1),
        per_page: z.number().int().min(0),
        total: z.number().int().min(0),
      }),
    })
    .transform(
      (response): ListPage<z.infer<S>> => ({
        items: response.data,
        page: response.meta.current_page,
        lastPage: response.meta.last_page,
        perPage: response.meta.per_page,
        total: response.meta.total,
      }),
    );
}

// Respuesta de cursorPaginate() de Laravel con un API Resource: data, links y meta con
// next_cursor y prev_cursor, sin total.
export function cursorPageSchema<S extends z.ZodType>(item: S) {
  return z
    .object({
      data: z.array(item),
      meta: z.object({
        per_page: z.number().int().min(0),
        next_cursor: z.string().nullable(),
        prev_cursor: z.string().nullable(),
      }),
    })
    .transform(
      (response): CursorPage<z.infer<S>> => ({
        items: response.data,
        perPage: response.meta.per_page,
        nextCursor: response.meta.next_cursor,
        prevCursor: response.meta.prev_cursor,
      }),
    );
}
