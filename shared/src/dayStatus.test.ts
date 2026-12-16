import { describe, expect, it } from 'vitest';
import { formFields, type AppForm, type FormField } from './appForms.js';
import { dayLine, openShiftNote, dayStatusFor, withDayStatus } from './dayStatus.js';
import { signingChoices } from './stepAnswers.js';

const ANA = '6ad95d52d225a79c08002e24';
const LUIS = '6ad95d52d225a79c08002e25';
const LABELS = { ingreso: 'Ingreso', refrigerio: 'Salida a refrigerio', retorno: 'Retorno de refrigerio', salida: 'Salida' };
type Choice = Extract<FormField, { kind: 'choice' }>;
const form = (status?: unknown): AppForm => ({ id: 'registrar_asistencia', title: 'Marcar', schema: { type: 'object', properties: { empleadoId: { type: 'string', title: 'Tu nombre', oneOf: [{ const: ANA, title: 'Ana' }, { const: LUIS, title: 'Luis' }], ...(status === undefined ? {} : { 'x-status': status }) }, accion: { type: 'string', title: 'Marca', enum: Object.keys(LABELS), 'x-labels': LABELS } }, required: ['empleadoId', 'accion'] } }) as unknown as AppForm;
const fieldsOf = (status?: unknown) => formFields(form(status)) as [Choice, Choice];
const working = { marcas: { ingreso: '07:02' }, siguiente: 'refrigerio', firmaRefrigerio: true, turnosCerradosHoy: 0, turnoAbierto: { desde: '07:02', fecha: '2026-12-16', deAyer: false } };
const closed = { marcas: { ingreso: '07:00', refrigerio: '12:00', retorno: '13:00', salida: '17:30' }, siguiente: 'ingreso', firmaRefrigerio: false, turnosCerradosHoy: 1 };
const night = { marcas: { ingreso: '19:00' }, siguiente: 'salida', firmaRefrigerio: false, turnosCerradosHoy: 0, turnoAbierto: { desde: '19:00', fecha: '2026-12-15', deAyer: true } };

describe('the state of the day of each person (`x-status`, agentes 16/12)', () => {
  it('the next mark is picked and the only one open; what was signed keeps its hour', () => {
    const [signer, mark] = fieldsOf({ [ANA]: working });
    const day = withDayStatus(mark, dayStatusFor(signer, ANA));
    expect(day.initial).toBe('refrigerio');
    expect(signingChoices(day, 'refrigerio')).toEqual([
      { value: 'ingreso', label: 'Ingreso', state: 'signed', time: '7:02' },
      { value: 'refrigerio', label: 'Refrigerio', state: 'picked' },
    ]);
  });

  it('a closed shift: what comes is a new entry, not a signed one', () => {
    const [signer, mark] = fieldsOf({ [ANA]: closed });
    const choices = signingChoices(withDayStatus(mark, dayStatusFor(signer, ANA)), 'ingreso');
    expect(choices.map((choice) => [choice.value, choice.state])).toEqual([['ingreso', 'picked'], ['refrigerio', 'signed'], ['retorno', 'signed'], ['salida', 'signed']]);
  });

  it('without the state, or with one that makes no sense, the four marks stay open and none is picked', () => {
    for (const status of [undefined, 'x', { [ANA]: { siguiente: 'otra' } }, { [LUIS]: working }]) {
      const [signer, mark] = fieldsOf(status);
      const day = withDayStatus(mark, dayStatusFor(signer, ANA));
      expect(day.initial).toBeUndefined();
      expect(signingChoices(day, undefined).map((choice) => choice.state)).toEqual(['open', 'open', 'open', 'open']);
    }
  });

  it('each person says how their day goes', () => {
    const line = (status: unknown) => dayLine(dayStatusFor(fieldsOf({ [ANA]: status })[0], ANA));
    expect(line(working)).toBe('Entró a las 7:02');
    expect(line({ ...working, marcas: { ingreso: '07:02', refrigerio: '12:30' }, siguiente: 'retorno' })).toBe('En refrigerio desde las 12:30');
    expect(line(closed)).toBe('Salió a las 17:30');
    expect(line(night)).toBe('Entró ayer a las 19:00');
    expect(line({ marcas: {}, siguiente: 'ingreso', firmaRefrigerio: true, turnosCerradosHoy: 0 })).toBe('Sin firmar hoy');
    expect(dayLine(undefined)).toBe('');
  });

  it('a shift from yesterday is told before signing', () => {
    const status = (raw: unknown) => dayStatusFor(fieldsOf({ [ANA]: raw })[0], ANA);
    expect(openShiftNote(status(night))).toBe('Tu turno empezó ayer a las 19:00.');
    expect(openShiftNote(status(working))).toBe('');
  });
});
