import { describe, expect, it } from 'vitest';
import { cardLabel, expenseReadingOf, mergeReadings, tapeReadingOf, readingKindOf, voucherReadingOf, withReading } from './photoReadings.js';
import { STEP_FORM_PRESETS } from './stepFormPresets.js';
import { stepsOf } from './stepForms.js';
import { formFields, type FormSchemaProperty } from './appForms.js';

const NONE = null;
describe('what agentes read from a photo', () => {
  it('a voucher: only clean values, each on its own', () => {
    expect(voucherReadingOf({ amount: 4500.5, date: '2026-12-16', currency: 'PEN', method: ' yape ', operation: '00123', reason: null })).toEqual({ amount: 4500.5, date: '2026-12-16', method: 'Yape', reference: '00123' });
    expect(voucherReadingOf({ amount: null, date: '2026-12-16', method: null, operation: null })).toEqual({ date: '2026-12-16' });
  });
  it('nothing read, an impossible amount or an error is no reading', () => {
    expect(voucherReadingOf({ amount: null, date: null, reason: 'unavailable' })).toBe(NONE);
    expect(voucherReadingOf({ amount: -3, date: '16/12' })).toBe(NONE);
    expect(voucherReadingOf('x')).toBe(NONE);
  });
  it('a voucher in dollars never fills the amount in soles, and says so', () => {
    const reading = voucherReadingOf({ amount: 1200, currency: 'USD', date: '2026-12-16', method: 'transferencia', operation: null, reason: null });
    expect(reading).toEqual({ dollars: true, date: '2026-12-16', method: 'Transferencia' });
    expect(cardLabel('Monto', 'monto', { missed: ['monto'], dollars: true })).toBe('Monto en soles · el voucher está en dólares');
    expect(cardLabel('N.º de operación', 'referencia', { missed: ['referencia'], dollars: true })).toBe('N.º de operación · no se leyó');
    expect(cardLabel('Fecha', 'fecha', { missed: [], dollars: true })).toBe('Fecha');
  });
  it('a tape: a number inside what the tank takes', () => {
    expect(tapeReadingOf({ level_cm: 112.5 }, { min: 0, max: 200 })).toBe(112.5);
    expect(tapeReadingOf({ level_cm: 1120 }, { min: 0, max: 200 })).toBe(NONE);
    expect(tapeReadingOf({ level_cm: null, reason: 'unreadable' }, {})).toBe(NONE);
    expect(tapeReadingOf({ level_cm: '112' }, {})).toBe(NONE);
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
    expect(readingKindOf('gauge')).toBe('tape');
  });
});

describe('what agentes read from the receipt of an expense', () => {
  it('the fuel invoice of 17/12: the total with taxes, the day it was issued and what was bought', () => {
    const body = { amount: 371.69, currency: 'PEN', date: '2026-12-17', payee: 'OPERGESAC', document: 'F002-0008916', description: 'Diesel B5 S50 · 17.393 GLL', reason: null };
    expect(expenseReadingOf(body)).toEqual({ amount: 371.69, date: '2026-12-17', description: 'Diesel B5 S50 17.393 GLL', supplier: 'OPERGESAC · F002-0008916' });
  });
  it('dollars never fill the amount in soles, and a day that is not one is dropped', () => {
    expect(expenseReadingOf({ amount: 90, currency: 'USD', date: '17/12/2026', description: 'Cemento' })).toEqual({ dollars: true, description: 'Cemento' });
  });
  it('nothing read, or not a receipt, is no reading', () => {
    expect(expenseReadingOf({ amount: null, date: null, description: null, reason: 'not_receipt' })).toBe(NONE);
    expect(expenseReadingOf({ amount: -5 })).toBe(NONE);
    expect(expenseReadingOf(null)).toBe(NONE);
  });
});

describe('two readings of the same photo', () => {
  const receipt = { amount: 371.69, date: '2026-12-17', description: 'Diesel' };
  const slip = { amount: 372, date: '2026-12-18', method: 'Yape', reference: '00123' };
  it('the first wins in what it read; the second fills what it did not', () => {
    expect(mergeReadings(receipt, slip)).toEqual({ amount: 371.69, date: '2026-12-17', description: 'Diesel', method: 'Yape', reference: '00123' });
    expect(mergeReadings({ description: 'Diesel' }, slip)).toEqual({ ...slip, description: 'Diesel' });
  });
  it('one of them, or none', () => {
    expect(mergeReadings(null, slip)).toEqual(slip);
    expect(mergeReadings(receipt, null)).toEqual(receipt);
    expect(mergeReadings(null, null)).toBe(NONE);
  });
  it('a receipt in dollars is not given the soles of the other reading', () => {
    expect(mergeReadings({ dollars: true }, { amount: 372 })).toEqual({ dollars: true });
  });
});
