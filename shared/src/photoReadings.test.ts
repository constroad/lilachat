import { describe, expect, it } from 'vitest';
import { dipstickReadingOf, readingKindOf, voucherReadingOf, withReading } from './photoReadings.js';
import { STEP_FORM_PRESETS } from './stepFormPresets.js';
import { stepsOf } from './stepForms.js';
import { formFields, type FormSchemaProperty } from './appForms.js';

const NONE = null;
describe('what agentes read from a photo', () => {
  it('a voucher: only clean values, each on its own', () => {
    expect(voucherReadingOf({ amount: 4500.5, date: '2026-12-16', method: ' Yape ', reference: '00123', reason: null })).toEqual({ amount: 4500.5, date: '2026-12-16', method: 'Yape', reference: '00123' });
    expect(voucherReadingOf({ amount: null, date: '2026-12-16', method: null, reference: null })).toEqual({ date: '2026-12-16' });
  });
  it('nothing read, an impossible amount or an error is no reading', () => {
    expect(voucherReadingOf({ amount: null, date: null, reason: 'unavailable' })).toBe(NONE);
    expect(voucherReadingOf({ amount: -3, date: '16/12' })).toBe(NONE);
    expect(voucherReadingOf('x')).toBe(NONE);
  });
  it('a dipstick: a number inside what the tank takes', () => {
    expect(dipstickReadingOf({ level_cm: 112 }, { min: 0, max: 200 })).toBe(112);
    expect(dipstickReadingOf({ level_cm: 1120 }, { min: 0, max: 200 })).toBe(NONE);
    expect(dipstickReadingOf({ level_cm: null, reason: 'unreadable' }, {})).toBe(NONE);
    expect(dipstickReadingOf({ level_cm: '112' }, {})).toBe(NONE);
  });
});

describe('a voucher in the form', () => {
  const properties = { voucherUrl: { type: 'string', 'x-input': 'photo' }, monto: { type: 'number', exclusiveMinimum: 0 }, fecha: { type: 'string', format: 'date' }, metodo: { type: 'string', maxLength: 5 }, referencia: { type: 'string', maxLength: 60 } } as Record<string, FormSchemaProperty>;
  const fields = formFields({ id: 'registrar_pago', title: 'x', schema: { type: 'object', properties } });
  const card = stepsOf(STEP_FORM_PRESETS.registrar_pago!, fields)[1]!;
  it('fills what was read and leaves blank what was not, today\'s date included', () => {
    expect(withReading(card, { amount: 4500 })).toEqual({ values: { monto: '4500', fecha: '', metodo: '', referencia: '' }, missed: ['fecha', 'metodo', 'referencia'] });
  });
  it('what does not fit the field is not read', () => {
    expect(withReading(card, { date: '2026-12-15', method: 'Transferencia' }).missed).toEqual(['monto', 'metodo', 'referencia']);
  });
  it('each step knows what to ask for', () => {
    expect(STEP_FORM_PRESETS.registrar_pago!.steps.map((step) => readingKindOf(step.look))).toEqual(['voucher', null, null]);
    expect(readingKindOf('gauge')).toBe('dipstick');
  });
});
