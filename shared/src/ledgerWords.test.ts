import { describe, expect, it } from 'vitest';
import { erased, methodOf, spokenNumber, withoutEdgeWords, withSpokenFigures } from './ledgerWords.js';

describe('figures said in words', () => {
  it.each([
    ['ciento veinte', 120],
    ['quinientos', 500],
    ['dos mil quinientos', 2500],
    ['mil doscientos cincuenta', 1250],
    ['un millon doscientos mil', 1_200_000],
    ['treinta y cinco', 35],
  ])('«%s» is %d', (phrase, value) => {
    expect(spokenNumber(phrase)).toBe(value);
  });
  it('anything else is not a figure', () => {
    expect(spokenNumber('peaje')).toBeUndefined();
  });
  it('become digits only before «soles», and «3 mil soles» stays as it is', () => {
    expect(withSpokenFigures('gaste ciento veinte soles en almuerzo')).toBe('gaste 120 soles en almuerzo');
    expect(withSpokenFigures('3 mil soles')).toBe('3 mil soles');
    expect(withSpokenFigures('una bolsa de cemento')).toBe('una bolsa de cemento');
  });
});

describe('how it was paid', () => {
  it.each([
    ['lo pague con mi tarjeta', 'Tarjeta'],
    ['pagado por transferencia', 'Transferencia'],
    ['adelanto 5000 por transferencia bcp', 'Transferencia BCP'],
    ['con yape', 'Yape'],
    ['en efectivo', 'Efectivo'],
    ['por deposito del bbva', 'Depósito BBVA'],
    ['con tarjeta de credito', 'Tarjeta de crédito'],
  ])('«%s» is %s', (words, method) => {
    expect(methodOf(words)).toBe(method);
  });
  it('a deposit of the client is no way of paying', () => {
    expect(methodOf('deposito del cliente')).toBeUndefined();
  });
});

describe('what is left of a phrase', () => {
  it('keeps the accents and capitals of what was written', () => {
    expect(erased('Viáticos de Aucallama, 500 SOLES', [/\b500 soles\b/g])).toBe('Viáticos de Aucallama,');
  });
  it('drops the little words at its edges', () => {
    expect(withoutEdgeWords('el peaje de')).toBe('peaje');
    expect(withoutEdgeWords('gasté en almuerzo para la cuadrilla')).toBe('almuerzo para la cuadrilla');
  });
});
