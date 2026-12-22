import { describe, expect, it } from 'vitest';
import { formFields, validateFormValues, type AppForm } from './appForms.js';
import { LEDGER_ACTIONS, SERVICE_EXPENSE_ACTION, ledgerValuesOf, ledgerProblemsOf } from './ledgerForm.js';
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

/** `registrar_gasto_de_servicio`: the expense in the service's own Finanzas (summary, Liquidación, «Gastos» of the page). */
const serviceExpense = (partidas = [{ const: 'p1', title: 'Combustible' }]): AppForm => ({
  id: 'registrar_gasto_de_servicio',
  title: 'Registrar un gasto de un servicio',
  schema: {
    type: 'object',
    required: ['servicioId', 'monto', 'descripcion', 'fotos'],
    properties: {
      servicioId: { type: 'string', title: 'Servicio', oneOf: SERVICE },
      partidaId: { type: 'string', title: 'Partida', oneOf: partidas },
      monto: { type: 'number', title: 'Monto', exclusiveMinimum: 0 },
      fecha: { type: 'string', format: 'date', title: 'Fecha' },
      descripcion: { type: 'string', title: 'Descripción', minLength: 1, maxLength: 120 },
      estado: { type: 'string', enum: ['pagado', 'por_pagar'], default: 'pagado', title: 'Estado', 'x-labels': { pagado: 'Pagado', por_pagar: 'Por pagar' } },
      metodo: { type: 'string', title: 'Medio de pago', maxLength: 60 },
      referencia: { type: 'string', title: 'N.º de operación', maxLength: 60 },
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

describe('an expense as the form of the service\'s own expense (José 22/12: «agrega el gasto del servicio»)', () => {
  const diesel: LedgerDraft = { ...gas, concept: 'Diesel B5 S50 17.393 GLL', supplier: 'OPERGESAC · F002-0008916', method: 'Efectivo' };
  it('the service tool is the preferred one for an expense; the project one stays as the fallback', () => {
    expect(SERVICE_EXPENSE_ACTION).toBe('registrar_gasto_de_servicio');
    expect(LEDGER_ACTIONS.expense).toBe('registrar_gasto');
  });
  it('fills the amount, day, description, who paid, how, the supplier in the note and the receipt', () => {
    const fields = formFields(serviceExpense());
    const values = ledgerValuesOf(fields, diesel, { photoIds: ['f1'], serviceId: 's1' }, NOW);
    expect(values).toMatchObject({ servicioId: 's1', monto: 180, fecha: '2026-12-18', descripcion: 'Diesel B5 S50 17.393 GLL', estado: 'por_pagar', metodo: 'Efectivo', nota: 'OPERGESAC · F002-0008916', fotos: ['f1'] });
    expect(values).not.toHaveProperty('deQue');
    expect(ledgerProblemsOf(fields, values)).toEqual({});
  });
  it('the partida (category) is chosen when the service has only one; with several it is left to the person', () => {
    const one = ledgerValuesOf(formFields(serviceExpense()), diesel, { photoIds: ['f1'], serviceId: 's1' }, NOW);
    expect(one.partidaId).toBe('p1');
    const many = ledgerValuesOf(formFields(serviceExpense([{ const: 'p1', title: 'Combustible' }, { const: 'p2', title: 'Peajes' }])), diesel, { photoIds: ['f1'], serviceId: 's1' }, NOW);
    expect(many).not.toHaveProperty('partidaId');
  });
  it('a note longer than the form takes is cut at a word', () => {
    const long = { ...diesel, supplier: `${'Inversiones y servicios generales '.repeat(5)}SAC` };
    expect(String(ledgerValuesOf(formFields(serviceExpense()), long, { photoIds: ['f1'], serviceId: 's1' }, NOW).nota).length).toBeLessThanOrEqual(120);
  });
});
