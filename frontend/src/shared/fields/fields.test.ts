import { describe, expect, it } from 'vitest';
import { fieldColumns } from './fieldDefinition';
import { scopeEntries } from './fieldScopeContext';
import { matchesSelection } from './selectionMatch';

// Piezas del diccionario de campos: valores de los campos hermanos, criterios evaluados en el
// cliente y columnas armadas desde las definiciones.

describe('scopeEntries', () => {
  it('convierte un texto en una entrada EQ en mayúsculas, o CP si tiene comodín', () => {
    expect(scopeEntries(' central ')).toEqual([{ sign: 'I', option: 'EQ', low: 'CENTRAL' }]);
    expect(scopeEntries('cen*')).toEqual([{ sign: 'I', option: 'CP', low: 'CEN*' }]);
  });

  it('no da entradas sin valor ni para valores que no son de un campo', () => {
    expect(scopeEntries('')).toEqual([]);
    expect(scopeEntries(undefined)).toEqual([]);
    expect(scopeEntries(3)).toEqual([]);
    expect(scopeEntries([{ key: 1, sku: 'TOR-M8' }])).toEqual([]);
  });

  it('descarta las entradas vacías de un criterio y pasa a patrón las que tienen comodín', () => {
    expect(
      scopeEntries([
        { sign: 'I', option: 'EQ', low: 'n*' },
        { sign: 'I', option: 'BT', low: 'a', high: 'c' },
        { sign: 'I', option: 'EQ', low: '' },
      ]),
    ).toEqual([
      { sign: 'I', option: 'CP', low: 'N*', high: undefined },
      { sign: 'I', option: 'BT', low: 'A', high: 'C' },
    ]);
  });
});

describe('matchesSelection', () => {
  it('une las inclusiones y resta las exclusiones', () => {
    const entries = [
      { sign: 'I', option: 'BT', low: 'A', high: 'N' },
      { sign: 'E', option: 'EQ', low: 'CENTRAL' },
    ] as const;

    expect(matchesSelection('BAHIA', entries)).toBe(true);
    expect(matchesSelection('CENTRAL', entries)).toBe(false);
    expect(matchesSelection('SUR', entries)).toBe(false);
  });

  it('compara patrones sin distinguir mayúsculas y sin tomar otros caracteres como comodín', () => {
    expect(matchesSelection('NORTE', [{ sign: 'I', option: 'CP', low: 'no*' }])).toBe(true);
    expect(matchesSelection('N.RTE', [{ sign: 'I', option: 'CP', low: 'N.R*' }])).toBe(true);
    expect(matchesSelection('NORTE', [{ sign: 'I', option: 'CP', low: 'N.R*' }])).toBe(false);
    expect(matchesSelection('NORTE', [{ sign: 'I', option: 'NP', low: 'SUR*' }])).toBe(true);
  });

  it('sin inclusiones abarca todo lo que no se excluye', () => {
    expect(matchesSelection('NORTE', [{ sign: 'E', option: 'EQ', low: 'SUR' }])).toBe(true);
    expect(matchesSelection('NORTE', [])).toBe(true);
  });
});

describe('fieldColumns', () => {
  it('toma el título, el formato y la suma de la definición y aplica las excepciones de la pantalla', () => {
    const t = (key: string) => `[${key}]`;
    const [quantity, status] = fieldColumns<{ quantity: number; status: string }>(
      [
        { field: { id: 'quantity', type: 'number', summable: true }, value: (row) => row.quantity },
        {
          field: { id: 'locationStatus', format: (value, translate) => translate(`locationStatus.values.${String(value)}`) },
          value: (row) => row.status,
          overrides: { header: 'Estado actual' },
        },
      ],
      t,
    );

    expect(quantity).toMatchObject({ id: 'quantity', header: '[quantity.column]', type: 'number', summable: true });
    expect(status?.header).toBe('Estado actual');
    expect(status?.format?.('active', { quantity: 1, status: 'active' })).toBe('[locationStatus.values.active]');
  });
});
