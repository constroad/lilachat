import { describe, expect, it } from 'vitest';
import { formFields, type AppForm, type FormSchemaProperty, type FormValues } from './appForms.js';
import { answerText, centimetersStep, cleanAmount, doneLines, listsAreStale, recentPicks, rememberPicks, reviewRows, signingChoices, stepQuestion } from './stepAnswers.js';
import { stepFormOf, stepsOf } from './stepForms.js';

const ID = (n: number) => String(n).padStart(24, '0');
const NOW = new Date(2026, 11, 16, 8, 14);
const of = (id: string, properties: Record<string, unknown>, required: string[] = []) => {
  const form: AppForm = { id, title: 'x', schema: { type: 'object', properties: properties as Record<string, FormSchemaProperty>, required } };
  const fields = formFields(form);
  const preset = stepFormOf(form);
  return { form, fields, preset: preset!, steps: preset ? stepsOf(preset, fields) : [] };
};
const photos = { type: 'array', 'x-input': 'photo', minItems: 1, maxItems: 6 };
const tank = of('registrar_medida_tanque', { tanqueId: { type: 'string', oneOf: [{ const: ID(1), title: 'Tanque 1' }] }, evento: { type: 'string', enum: ['medida'], 'x-labels': { medida: 'Medida' } }, nivelCm: { type: 'number', 'x-unit': 'cm' }, fotos: photos, nota: { type: 'string' }, medidoEn: { type: 'string', format: 'date-time' } }, ['tanqueId', 'evento', 'nivelCm', 'fotos', 'nota']);
const payment = of('registrar_pago', { voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true, 'x-accept': ['image', 'pdf'] }, monto: { type: 'number' }, fecha: { type: 'string', format: 'date' }, metodo: { type: 'string', maxLength: 60 }, referencia: { type: 'string', maxLength: 60 }, servicioId: { type: 'string', oneOf: [{ const: ID(1), title: 'Av. Los Olivos' }] }, proyectoId: { type: 'string', title: 'Proyecto', oneOf: [{ const: ID(2), title: 'Lurín' }] } }, ['voucherUrl', 'monto', 'fecha']);
const text = (kit: typeof tank, key: string, values: FormValues, files = {}) => answerText(kit.steps.find((step) => step.key === key)!, values, { now: NOW, files });

describe('an answer in a few words', () => {
  it('a choice, a number with its unit and the photos', () => {
    expect(text(tank, 'tanqueId', { tanqueId: ID(1) })).toBe('Tanque 1');
    expect(text(tank, 'fotos', { fotos: ['a'], nivelCm: '112' })).toBe('112 cm');
    const material = of('registrar_recepcion_material', { fletero: { type: 'string', maxLength: 60 }, m3: { type: 'number', 'x-unit': 'm³' }, fotos: photos }, ['fletero', 'm3', 'fotos']);
    expect(text(material, 'm3', { m3: '18' })).toBe('18 m³');
    expect(text(material, 'fotos', { fotos: ['a'] })).toBe('1 foto');
    expect(text(material, 'fotos', { fotos: ['a', 'b'] })).toBe('2 fotos');
  });
  it('the money of a payment, and where it goes', () => {
    expect(text(payment, 'monto', { monto: '4500' })).toBe('S/ 4,500.00');
    expect(text(payment, 'servicioId', { proyectoId: ID(2) })).toBe('Lurín');
  });
  it('the voucher is a photo or a PDF by its name', () => {
    expect(text(payment, 'voucherUrl', { voucherUrl: 'f1' })).toBe('Foto');
    expect(text(payment, 'voucherUrl', { voucherUrl: 'f1' }, { f1: { name: 'voucher.pdf', mime: 'application/pdf' } })).toBe('voucher.pdf');
  });
});

describe('the question on screen', () => {
  const gauge = tank.steps.find((step) => step.key === 'fotos')!;
  it('the dipstick: the photo, then the number it shows, then the number by hand', () => {
    expect(stepQuestion(gauge, {}, null)).toBe('Toma foto de la wincha');
    expect(stepQuestion(gauge, { fotos: ['a'] }, 'reading')).toBe('Leyendo la wincha…');
    expect(stepQuestion(gauge, { fotos: ['a'], nivelCm: '112' }, 'read')).toBe('¿La wincha marca 112 cm?');
    expect(stepQuestion(gauge, { fotos: ['a'] }, null)).toBe('¿Cuánto marca la wincha?');
  });
  it('the payment says «lo que leímos» only when something was read', () => {
    const card = payment.steps.find((step) => step.key === 'monto')!;
    expect(stepQuestion(card, {}, null)).toBe('Escribe los datos del pago');
    expect(stepQuestion(card, {}, 'read')).toBe('Revisa lo que leímos');
  });
});

describe('the review', () => {
  it('every answer, and the day it was measured', () => {
    const values = { tanqueId: ID(1), evento: 'medida', nivelCm: 112, fotos: ['a'], nota: 'Antes de producir', medidoEn: '2026-12-16T08:14' };
    expect(reviewRows(tank.preset, tank.steps, tank.fields, values, { now: NOW, files: {} })).toEqual([
      { key: 'tanqueId', label: 'Tanque', text: 'Tanque 1' },
      { key: 'evento', label: 'Motivo', text: 'Medida' },
      { key: 'fotos', label: 'Nivel', text: '112 cm' },
      { key: 'nota', label: 'Observación', text: 'Antes de producir' },
      { key: 'medidoEn', label: 'Fecha y hora', text: 'Hoy, 8:14', field: 'medidoEn' },
    ]);
  });
  it('the payment adds its date, way and number; «Proyecto» when it is one', () => {
    const rows = reviewRows(payment.preset, payment.steps, payment.fields, { voucherUrl: 'f', monto: 10, fecha: '2026-12-15', proyectoId: ID(2) }, { now: NOW, files: {} });
    expect(rows.map((row) => [row.key, row.label, row.text])).toEqual([
      ['voucherUrl', 'Voucher', 'Foto'],
      ['monto', 'Monto', 'S/ 10.00'],
      ['servicioId', 'Proyecto', 'Lurín'],
      ['monto', 'Fecha, medio y operación', '15/12/2026, sin medio, sin número'],
    ]);
  });
});

describe('where a payment goes when its service was already known (José 16/12)', () => {
  const known = [{ name: 'servicioId', label: 'Servicio', text: 'Av. Los Olivos', sub: 'Andina' }];
  it('is read before saving, with its client, and cannot be changed there', () => {
    const steps = payment.steps.filter((step) => step.look !== 'target');
    const rows = reviewRows(payment.preset, steps, payment.fields, { voucherUrl: 'f', monto: 10, fecha: '2026-12-15' }, { now: NOW, files: {}, known });
    expect(rows.map((row) => row.label)).toEqual(['Voucher', 'Monto', 'Servicio', 'Fecha, medio y operación']);
    expect(rows[2]).toEqual({ key: 'servicioId', label: 'Servicio', text: 'Av. Los Olivos', sub: 'Andina', fixed: true });
  });
  it('and the closing says it too', () => {
    const steps = payment.steps.filter((step) => step.look !== 'target');
    expect(doneLines({ id: 'registrar_pago' }, steps, { monto: 10 }, { now: NOW, files: {}, known })).toEqual(['S/ 10.00', 'Av. Los Olivos']);
  });
});

describe('the typed numbers', () => {
  it('an amount as people write it', () => {
    expect(cleanAmount('4,500.00')).toBe('4500.00');
    expect(cleanAmount('S/ 4 500')).toBe('4500');
    expect(cleanAmount('12,5')).toBe('12.5');
    expect(cleanAmount('1.234,56')).toBe('1234.56');
    expect(cleanAmount('')).toBe('');
  });
  it('one centimeter more or less, inside the limits, keeping the half', () => {
    const field = { min: 0, max: 200 };
    expect(centimetersStep('112', 1, field)).toBe('113');
    expect(centimetersStep('112.5', -1, field)).toBe('111.5');
    expect(centimetersStep('', 1, field)).toBe('1');
    expect(centimetersStep('0', -1, field)).toBe('0');
    expect(centimetersStep('200', 1, field)).toBe('200');
  });
});

describe('the marks of the day', () => {
  const action = (extra: object) => of('x', { accion: { type: 'string', enum: ['ingreso', 'refrigerio', 'retorno', 'salida'], 'x-labels': { ingreso: 'Ingreso', refrigerio: 'Salida a refrigerio', retorno: 'Retorno de refrigerio', salida: 'Salida' }, ...extra } }).fields[0] as Parameters<typeof signingChoices>[0];
  it('without the state of the day: the four, none decided for the person', () => {
    expect(signingChoices(action({}), undefined).map((one) => [one.label, one.state])).toEqual([['Ingreso', 'open'], ['Refrigerio', 'open'], ['Retorno', 'open'], ['Salida', 'open']]);
  });
});

describe('lists of another owner', () => {
  const owner = (initial?: string) => of('registrar_recepcion_material', { duenoId: { type: 'string', oneOf: [{ const: ID(1), title: 'A' }, { const: ID(2), title: 'B' }], 'x-refresh': true, ...(initial ? { default: initial } : {}) } }).fields;
  it('are stale until the form comes back for the one picked', () => {
    expect(listsAreStale(owner(), {})).toBe(false);
    expect(listsAreStale(owner(), { duenoId: ID(1) })).toBe(true);
    expect(listsAreStale(owner(ID(1)), { duenoId: ID(1) })).toBe(false);
    expect(listsAreStale(owner(ID(1)), { duenoId: ID(2) })).toBe(true);
  });
});

describe('what was used last', () => {
  it('the latest first, once each, three at most', () => {
    const seen = ['a', 'b', 'a', 'c', 'd'].reduce((memory, pla) => rememberPicks(memory, 'f', { pla }, ['pla']), {});
    expect(recentPicks(seen, 'f', 'pla')).toEqual(['d', 'c', 'a']);
    expect(recentPicks(seen, 'f', 'otro')).toEqual([]);
    expect(recentPicks({ f: 'roto' } as never, 'f', 'pla')).toEqual([]);
  });
});

describe('the closing screen', () => {
  it('says what was saved', () => {
    expect(doneLines(payment.form, payment.steps, { monto: 4500, servicioId: ID(1) }, { now: NOW, files: {} })).toEqual(['S/ 4,500.00', 'Av. Los Olivos']);
    expect(doneLines(tank.form, tank.steps, { tanqueId: ID(1), nivelCm: 112, fotos: ['a'] }, { now: NOW, files: {} })).toEqual(['Tanque 1 en 112 cm']);
  });
});
