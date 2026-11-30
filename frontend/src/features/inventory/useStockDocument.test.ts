import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStockDocument, visibleItemRows } from './useStockDocument';

// La grilla de posiciones (regla de diseño de pantallas, punto 5): diez filas siempre, una más
// al completar la última y las filas vacías del medio fuera del documento al grabar.

const locationFields = ['location'] as const;

function fill(result: { current: ReturnType<typeof useStockDocument<'location'>> }, index: number, sku: string) {
  const key = result.current.rows[index]?.key ?? -1;

  act(() => {
    result.current.grid.onChange(key, 'sku', sku);
    result.current.grid.onChange(key, 'location', 'A-01-01');
    result.current.grid.onChange(key, 'quantity', '1');
  });
}

describe('useStockDocument', () => {
  it('muestra diez filas y agrega la undécima al completar la décima', () => {
    const { result } = renderHook(() => useStockDocument(locationFields));

    expect(result.current.rows).toHaveLength(visibleItemRows);
    expect(result.current.dirty).toBe(false);

    for (let index = 0; index < visibleItemRows - 1; index++) {
      fill(result, index, `ART-${String(index)}`);
    }

    expect(result.current.rows).toHaveLength(visibleItemRows);

    fill(result, visibleItemRows - 1, 'ART-9');

    expect(result.current.rows).toHaveLength(visibleItemRows + 1);
    expect(result.current.dirty).toBe(true);
  });

  it('quita las filas vacías del medio al tomar las posiciones y vuelve a completar diez', () => {
    const { result } = renderHook(() => useStockDocument(locationFields));

    fill(result, 0, 'ART-1');
    fill(result, 1, 'ART-2');
    fill(result, 2, 'ART-3');

    const middle = result.current.rows[1]?.key ?? -1;

    act(() => {
      result.current.grid.onChange(middle, 'sku', '');
      result.current.grid.onChange(middle, 'location', '');
      result.current.grid.onChange(middle, 'quantity', '');
    });

    let taken: string[] = [];

    act(() => {
      taken = result.current.takeFilledRows().map((row) => row.sku);
    });

    expect(taken).toEqual(['ART-1', 'ART-3']);
    expect(result.current.rows.map((row) => row.sku).slice(0, 3)).toEqual(['ART-1', 'ART-3', '']);
    expect(result.current.rows).toHaveLength(visibleItemRows);
  });
});
