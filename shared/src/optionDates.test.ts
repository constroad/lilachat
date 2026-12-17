import { describe, expect, it } from 'vitest';
import { choiceOptions, type ChoiceOption } from './appFormOptions.js';
import { formFields } from './appForms.js';
import { inListOrder, newestFirst, optionDatesLine, showsDates } from './optionDates.js';

const option = (value: string, start?: string | null, end?: string | null): ChoiceOption => ({ value, label: value, ...(start !== undefined || end !== undefined ? { dates: { ...(start ? { start } : {}), ...(end ? { end } : {}) } } : {}) });

describe('the dates of a service or a project (José 16/12)', () => {
  it('both, only a start, only an end, and none', () => {
    expect(optionDatesLine(option('a', '2026-12-02', '2026-12-18'))).toBe('02/12/2026 al 18/12/2026');
    expect(optionDatesLine(option('a', '2026-11-24', null))).toBe('Desde el 24/11/2026');
    expect(optionDatesLine(option('a', null, '2026-11-24'))).toBe('Hasta el 24/11/2026');
    expect(optionDatesLine(option('a', null, null))).toBe('Sin fechas');
  });

  it('one day is said once', () => {
    expect(optionDatesLine(option('a', '2026-12-02', '2026-12-02'))).toBe('02/12/2026');
  });

  it('a product that does not send dates yet shows none, it does not claim there are none', () => {
    expect(showsDates([option('a'), option('b')])).toBe(false);
    expect(showsDates([option('a'), option('b', null)])).toBe(true);
  });

  it('the newest start first, undated last, ties as they came', () => {
    const list = [option('old', '2026-01-05'), option('none', null), option('new', '2026-12-02'), option('same', '2026-12-02'), option('endOnly', null, '2026-06-01')];
    expect(newestFirst(list).map((one) => one.value)).toEqual(['new', 'same', 'endOnly', 'old', 'none']);
  });

  it('without dates the order of the product stays', () => {
    const list = [option('b'), option('a')];
    expect(newestFirst(list).map((one) => one.value)).toEqual(['b', 'a']);
    expect(inListOrder(list).map((one) => one.value)).toEqual(['b', 'a']);
    expect(inListOrder([option('old', '2026-01-05'), option('new', '2026-12-02')]).map((one) => one.value)).toEqual(['new', 'old']);
  });

  it('two short services with dates are a list, never buttons side by side that would leave them out', () => {
    const fieldOf = (extra: Record<string, unknown>) => formFields({ id: 'gasto', title: 'Gasto', schema: { type: 'object', properties: { obra: { type: 'string', oneOf: [{ const: 'a', title: 'Uno', ...extra }, { const: 'b', title: 'Dos' }] } } } })[0];
    expect(fieldOf({ 'x-start': '2026-12-02' })).toMatchObject({ searchable: true, segmented: false });
    expect(fieldOf({})).toMatchObject({ searchable: false, segmented: true });
  });
});

describe('the extras of an option', () => {
  const read = (raw: Record<string, unknown>) => choiceOptions({ oneOf: [{ const: 's1', title: 'Obra', ...raw }] })![0]!;
  it('reads x-start and x-end, null when the product says it has none', () => {
    expect(read({ 'x-start': '2026-12-02', 'x-end': null }).dates).toEqual({ start: '2026-12-02' });
    expect(read({ 'x-start': null, 'x-end': null }).dates).toEqual({});
    expect(read({}).dates).toBeUndefined();
  });
  it('a moment keeps its day, and what is not a date is dropped', () => {
    expect(read({ 'x-start': '2026-12-02T05:00:00.000Z', 'x-end': 'mañana' }).dates).toEqual({ start: '2026-12-02' });
  });
  it('a tank level stays between 0 and 1', () => {
    expect(read({ 'x-level': 0.62 }).level).toBe(0.62);
    expect(read({ 'x-level': 1.4 }).level).toBeUndefined();
    expect(read({ 'x-level': '0.5' }).level).toBeUndefined();
    expect([read({ 'x-color': '#16A34A' }).color, read({ 'x-color': 'verde' }).color]).toEqual(['#16a34a', undefined]);
  });
});
