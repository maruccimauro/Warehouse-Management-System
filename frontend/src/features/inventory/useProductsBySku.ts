import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { productsQueryKey, resolveProduct } from '@/features/catalog/catalogApi';
import { useUnits } from '@/features/catalog/catalogQueries';

export interface ProductInfo {
  name: string;
  // Código de la unidad de medida base; vacío hasta leer las unidades.
  unit: string;
}

// Descripción y unidad base de los artículos de una lista que trae solo el SKU (las líneas de
// una operación, los bloqueos de stock), leídos del catálogo una vez por SKU distinto.
export function useProductsBySku(skus: readonly string[]): ReadonlyMap<string, ProductInfo> {
  const units = useUnits();
  const distinct = useMemo(() => [...new Set(skus)].sort(), [skus]);
  const results = useQueries({
    queries: distinct.map((sku) => ({
      queryKey: [...productsQueryKey, 'resolve', sku],
      queryFn: ({ signal }: { signal: AbortSignal }) => resolveProduct(sku, signal).then((product) => product ?? null),
      staleTime: 60_000,
    })),
  });
  const dataKey = results.map((result) => result.dataUpdatedAt).join('|');

  return useMemo(
    () =>
      new Map(
        distinct.flatMap((sku, index) => {
          const product = results[index]?.data;

          if (product === undefined || product === null) {
            return [];
          }

          const unit = units.data?.find((candidate) => candidate.id === product.base_uom_id)?.code ?? '';

          return [[sku, { name: product.name, unit }] as const];
        }),
      ),
    // results cambia de identidad en cada render; el mapa cambia cuando llega una lectura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [distinct, dataKey, units.data],
  );
}
