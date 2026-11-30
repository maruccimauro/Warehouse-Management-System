import { describe, expect, it } from 'vitest';
import { formatItemNumber, indexOfItem, itemNumberAt } from './itemNumbers';

describe('posiciones de diez en diez', () => {
  it('numera cada lugar de la grilla de diez en diez y lo muestra con cuatro dígitos', () => {
    expect([0, 1, 2].map(itemNumberAt)).toEqual([10, 20, 30]);
    expect(formatItemNumber(itemNumberAt(0))).toBe('0010');
    expect(formatItemNumber(1230)).toBe('1230');
  });

  it('ubica en la grilla la posición de un mensaje del servidor y descarta lo que no es una posición', () => {
    expect(indexOfItem(10)).toBe(0);
    expect(indexOfItem(30)).toBe(2);
    expect(indexOfItem(15)).toBeUndefined();
    expect(indexOfItem(0)).toBeUndefined();
    expect(indexOfItem('10')).toBeUndefined();
  });
});
