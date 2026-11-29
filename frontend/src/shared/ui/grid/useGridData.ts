import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';
import { maxPerPage, type CursorListParams, type ListPage, type ListParams } from '@/shared/api/listing';
import type { GridSource } from './gridTypes';

// Tope de la exportación en modo servidor y cursor (D5 de E2.00): 25 páginas de 200. Más que
// eso pide un endpoint CSV con streaming en el backend (fuera del alcance de E3).
export const maxExportRows = 5000;

export interface GridData<TData> {
  rows: readonly TData[];
  // Total del servidor; en modo local, las filas recibidas. En modo cursor no se conoce.
  total: number | undefined;
  lastPage: number;
  // Cursores de la página visible en modo cursor; null en los extremos y en los otros modos.
  nextCursor: string | null;
  prevCursor: string | null;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => void;
}

interface FetchedPage<TData> {
  items: TData[];
  total: number | undefined;
  lastPage: number;
  nextCursor: string | null;
  prevCursor: string | null;
}

const noRows: readonly never[] = [];

// params lleva la página como contador en modo cursor: la petición usa cursor en su lugar.
export function useGridData<TData>(source: GridSource<TData>, params: ListParams, cursor?: string): GridData<TData> {
  const remote = source.kind === 'local' ? undefined : source;
  const query = useQuery({
    queryKey: [...(remote?.queryKey ?? ['grid', 'local']), 'list', remote?.kind === 'cursor' ? { ...params, page: undefined, cursor } : params],
    queryFn:
      remote === undefined
        ? skipToken
        : async ({ signal }): Promise<FetchedPage<TData>> => {
            if (remote.kind === 'server') {
              const page = await remote.fetchPage(params, signal);

              return { items: page.items, total: page.total, lastPage: page.lastPage, nextCursor: null, prevCursor: null };
            }

            const page = await remote.fetchPage({ perPage: params.perPage, sort: params.sort, filters: params.filters, cursor }, signal);

            return { items: page.items, total: undefined, lastPage: 1, nextCursor: page.nextCursor, prevCursor: page.prevCursor };
          },
    // Al cambiar de página u orden se mantiene la página anterior hasta que llega la nueva: la
    // grilla no parpadea ni pierde la posición del foco.
    placeholderData: keepPreviousData,
  });

  if (source.kind === 'local') {
    return {
      rows: source.rows,
      total: source.rows.length,
      lastPage: 1,
      nextCursor: null,
      prevCursor: null,
      isLoading: false,
      isFetching: false,
      error: null,
      refetch: () => undefined,
    };
  }

  return {
    rows: query.data?.items ?? noRows,
    total: source.kind === 'server' ? (query.data?.total ?? 0) : undefined,
    lastPage: query.data?.lastPage ?? 1,
    nextCursor: query.data?.nextCursor ?? null,
    prevCursor: query.data?.prevCursor ?? null,
    isLoading: query.isPending,
    isFetching: query.isFetching,
    error: query.error,
    refetch: () => {
      void query.refetch();
    },
  };
}

export interface ExportResult<TData> {
  rows: TData[];
  // Hay filas que no entraron por el tope. total es el del servidor cuando se conoce.
  truncated: boolean;
  total: number | undefined;
}

// Recorre las páginas con el mismo orden y filtros que se ven, hasta el tope. Las peticiones
// van en serie: no compiten con la sesión del usuario ni saturan el backend.
export async function fetchAllPages<TData>(
  fetchPage: Extract<GridSource<TData>, { kind: 'server' }>['fetchPage'],
  params: Omit<ListParams, 'page' | 'perPage'>,
  signal: AbortSignal,
): Promise<ExportResult<TData>> {
  const rows: TData[] = [];
  let page = 1;
  let result: ListPage<TData>;

  do {
    result = await fetchPage({ ...params, page, perPage: maxPerPage }, signal);
    rows.push(...result.items);
    page += 1;
  } while (page <= result.lastPage && rows.length < maxExportRows);

  return { rows: rows.slice(0, maxExportRows), truncated: result.total > maxExportRows, total: result.total };
}

// Lo mismo en modo cursor, siguiendo el cursor siguiente desde el principio. Sin total: se sabe
// que quedaron filas afuera porque el tope llegó con otra página por delante.
export async function fetchAllCursorPages<TData>(
  fetchPage: Extract<GridSource<TData>, { kind: 'cursor' }>['fetchPage'],
  params: Omit<CursorListParams, 'cursor' | 'perPage'>,
  signal: AbortSignal,
): Promise<ExportResult<TData>> {
  const rows: TData[] = [];
  let cursor: string | undefined;
  let more: boolean;

  do {
    const result = await fetchPage({ ...params, cursor, perPage: maxPerPage }, signal);

    rows.push(...result.items);
    cursor = result.nextCursor ?? undefined;
    more = cursor !== undefined;
  } while (more && rows.length < maxExportRows);

  return { rows: rows.slice(0, maxExportRows), truncated: more || rows.length > maxExportRows, total: undefined };
}
