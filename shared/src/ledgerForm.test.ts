import { describe, expect, it } from 'vitest';
import { formFields, validateFormValues, type AppForm } from './appForms.js';
import { LEDGER_ACTIONS, ledgerValuesOf, ledgerProblemsOf } from './ledgerForm.js';
import type { LedgerDraft } from './ledgerTalk.js';

const NOW = new Date('2026-12-18T17:00:00Z');
const SERVICE = [{ const: 's1', title: 'Asfaltado Av. Los Álamos' }];
/** Portal's `registrar_pago` as agentes publishes it (shortcut, 16/12). */
const payment = (): AppForm => ({
  id: 'registrar_pago',
  title: 'Registrar un pago',
  schema: {
    type: 'object',
    required: ['servicioId', 'fecha', 'monto', 'voucherUrl'],
    properties: {
      servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICE },
      fecha: { type: 'string', format: 'date', title: 'Fecha del pago' },
      monto: { type: 'number', title: 'Monto (S/)', exclusiveMinimum: 0 },
      metodo: { type: 'string', title: 'Método', maxLength: 40 },
      referencia: { type: 'string', title: 'N.º de operación', maxLength: 40 },
      nota: { type: 'string', title: 'Nota', maxLength: 120 },
      voucherUrl: { type: 'array', title: 'Voucher', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 1 },
    },
  },
} as AppForm);
/** `registrar_gasto`: «por pagar» is the one to be returned. */
const expense = (): AppForm => ({
  id: 'registrar_gasto',
  title: 'Registrar un gasto',
  schema: {
    type: 'object',
    required: ['deQue', 'servicioId', 'monto', 'descripcion', 'fotos'],
    properties: {
      deQue: { type: 'string', enum: ['proyecto', 'servicio'], title: '¿De qué es?', 'x-labels': { proyecto: 'Proyecto', servicio: 'Servicio' } },
      estado: { type: 'string', enum: ['pagado', 'por_pagar'], default: 'pagado', title: 'Estado', 'x-labels': { pagado: 'Pagado', por_pagar: 'Por pagar' } },
      servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICE },
      monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 },
      fecha: { type: 'string', format: 'date', title: 'Fecha' },
      descripcion: { type: 'string', title: 'Descripción', minLength: 1, maxLength: 40 },
      fotos: { type: 'array', title: 'Comprobante', 'x-input': 'photo', items: { type: 'string', format: 'uri' }, minItems: 1, maxItems: 6 },
      nota: { type: 'string', title: 'Nota', maxLength: 120 },
    },
  },
} as AppForm);

const advance: LedgerDraft = { kind: 'payment', amount: 5000, date: '2026-12-18', method: 'Transferencia', reference: '004512', concept: 'Segunda armada', hasVoucher: true, dollars: false };
const gas: LedgerDraft = { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Combustible de la camioneta', reimbursable: true, hasVoucher: true, dollars: false };

describe('which action each kind runs', () => {
  it('the payment and the expense are Portal\'s own', () => {
    expect(LEDGER_ACTIONS).toEqual({ payment: 'registrar_pago', expense: 'registrar_gasto' });
  });
});

describe('an advance as the form of the payment', () => {
  it('fills what the form has, with the voucher\'s file', () => {
    const form = payment();
    const values = ledgerValuesOf(formFields(form), advance, { photoIds: ['f1'], serviceId: 's1' }, NOW);
    expect(values).toMatchObject({ servicioId: 's1', fecha: '2026-12-18', monto: 5000, metodo: 'Transferencia', referencia: '004512', nota: 'Segunda armada', voucherUrl: ['f1'] });
    expect(validateFormValues(formFields(form), values).ok).toBe(true);
  });
  it('leaves out what the form does not ask for, and never invents a field', () => {
    const form = payment();
    delete (form.schema.properties as Record<string, unknown>).referencia;
    const values = ledgerValuesOf(formFields(form), advance, { photoIds: ['f1'], serviceId: 's1' }, NOW);
    expect(values).not.toHaveProperty('referencia');
  });
  it('a service the form does not list is not forced', () => {
    const values = ledgerValuesOf(formFields(payment()), advance, { photoIds: ['f1'], serviceId: 'other' }, NOW);
    expect(values.servicioId).toBeUndefined();
    expect(ledgerProblemsOf(formFields(payment()), values)).toHaveProperty('servicioId');
  });
});

describe('an expense as the form of the expense', () => {
  it('one to be returned is «por pagar»; one the company paid is «pagado»', () => {
    const fields = formFields(expense());
    expect(ledgerValuesOf(fields, gas, { photoIds: ['f1'], serviceId: 's1' }, NOW)).toMatchObject({ deQue: 'servicio', estado: 'por_pagar', servicioId: 's1', monto: 180, descripcion: 'Combustible de la camioneta', fotos: ['f1'] });
    expect(ledgerValuesOf(fields, { ...gas, reimbursable: false }, { photoIds: ['f1'], serviceId: 's1' }, NOW).estado).toBe('pagado');
  });
  it('a description longer than the form takes is cut at a word', () => {
    const long = { ...gas, concept: 'Combustible de la camioneta para la obra de Pachacámac' };
    const text = String(ledgerValuesOf(formFields(expense()), long, { photoIds: ['f1'], serviceId: 's1' }, NOW).descripcion);
    expect(text.length).toBeLessThanOrEqual(40);
    expect(text.endsWith('…')).toBe(true);
  });
  it('as the form validates it, it can go', () => {
    const fields = formFields(expense());
    expect(ledgerProblemsOf(fields, ledgerValuesOf(fields, gas, { photoIds: ['f1'], serviceId: 's1' }, NOW))).toEqual({});
  });
  it('without a photo the form says what is missing', () => {
    const fields = formFields(expense());
    expect(ledgerProblemsOf(fields, ledgerValuesOf(fields, gas, { photoIds: [], serviceId: 's1' }, NOW))).toHaveProperty('fotos');
  });
});
