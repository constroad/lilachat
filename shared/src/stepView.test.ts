import { describe, expect, it } from 'vitest';
import type { AppForm, FormValues } from './appForms.js';
import { StepSession } from './stepSession.js';
import { continueButtonOf, keptSession, releaseSession, signingView } from './stepView.js';
import type { EphemeralAnswer } from './botCommands.js';

const ANA = '6ad95d52d225a79c08002e24';
const signing = (marks = true): AppForm => ({
  id: 'registrar_asistencia', title: 'Marcar', submitLabel: 'Marcar',
  schema: { type: 'object', properties: { empleadoId: { type: 'string', title: 'Tu nombre', oneOf: [{ const: ANA, title: 'Ana Torres' }] }, ...(marks ? { accion: { type: 'string', title: 'Marca', enum: ['ingreso', 'salida'], 'x-labels': { ingreso: 'Ingreso', salida: 'Salida' } } } : {}), ubicacion: { type: 'object', title: 'Ubicación', 'x-input': 'location' }, foto: { type: 'string', format: 'uri', title: 'Foto', 'x-input': 'photo' }, actividades: { type: 'string', title: 'Actividades', 'x-visible-if': { accion: ['salida'] } } }, required: ['empleadoId', 'ubicacion', 'foto'] },
}) as unknown as AppForm;
const viewOf = (form: AppForm, values: FormValues, extra: { waiting?: boolean } = {}) => {
  const session = new StepSession(form);
  session.type(values);
  return signingView(session, session.state, { waiting: extra.waiting ?? false, phase: 'Tomando la foto…' });
};

describe('what a signing shows', () => {
  it('without a mark picked the button says so and stays off', () => {
    const view = viewOf(signing(), { empleadoId: ANA });
    expect(view.person?.label).toBe('Ana Torres');
    expect([view.label, view.disabled, view.rest.length]).toEqual(['Elige qué firmas', true, 0]);
  });

  it('with the mark of leaving it names it and asks for the activities', () => {
    const view = viewOf(signing(), { empleadoId: ANA, accion: 'salida' });
    expect([view.label, view.disabled]).toEqual(['Firmar salida', false]);
    expect(view.rest.map((field) => field.name)).toEqual(['actividades']);
  });

  it('a form without marks signs at once', () => {
    expect(viewOf(signing(false), { empleadoId: ANA })).toMatchObject({ label: 'Firmar', disabled: false });
  });

  it('while the app answers it is busy', () => {
    expect(viewOf(signing(), { empleadoId: ANA, accion: 'ingreso' }, { waiting: true })).toMatchObject({ busy: true, label: 'Enviando…' });
  });

  it('what the app refused is said once each', () => {
    const session = new StepSession(signing());
    session.type({ empleadoId: ANA, accion: 'ingreso' });
    session.refuse({ accion: 'Ya marcaste ingreso.' });
    expect(signingView(session, session.state, { waiting: false, phase: '' }).errors).toContain('Ya marcaste ingreso.');
  });
});

const tank: AppForm = { id: 'registrar_medida_tanque', title: 'Medir', submitLabel: 'Guardar', schema: { type: 'object', properties: { tanqueId: { type: 'string', title: 'Tanque', oneOf: [{ const: 't1', title: 'Tanque 1' }] }, nivelCm: { type: 'number', title: 'Nivel', maximum: 2000, 'x-unit': 'cm' }, fotos: { type: 'array', items: { type: 'string', format: 'uri' }, title: 'Fotos', 'x-input': 'photo' }, nota: { type: 'string', title: 'Observación', minLength: 1, maxLength: 300 } }, required: ['tanqueId', 'nivelCm', 'fotos', 'nota'] } } as unknown as AppForm;

describe('the button of a step', () => {
  const gauge = (session: StepSession) => session.steps.find((step) => step.look === 'gauge')!;

  it('a choice needs none, and neither does a photo that was not taken', () => {
    const session = new StepSession(tank);
    expect(continueButtonOf(session.steps[0]!, session.state)).toBeNull();
    expect(continueButtonOf(gauge(session), session.state)).toBeNull();
  });

  it('with the photo up it says the number it keeps', async () => {
    const session = new StepSession(tank);
    await session.addShot('fotos', { uri: 'file:///a.jpg', mime: 'image/jpeg' }, async () => ({ ok: true, fileId: 'f1' }), async () => null);
    expect(continueButtonOf(gauge(session), session.state)).toMatchObject({ label: 'Continuar', disabled: true });
    session.type({ nivelCm: '112' });
    expect(continueButtonOf(gauge(session), session.state)).toMatchObject({ label: 'Sí, 112 cm', disabled: false, busy: false });
    // Out of range: the button answers, and says why.
    session.type({ nivelCm: '90000' });
    expect(continueButtonOf(gauge(session), session.state)).toMatchObject({ disabled: false });
    session.confirm(gauge(session));
    expect(session.state.errors.nivelCm).toBeTruthy();
    expect(session.state.confirmed).toEqual([]);
  });
});

describe('the session of an open form', () => {
  const answer = { commandId: 'kept-1', appName: 'QA', command: '', state: 'form', response: { responseType: 'form', form: tank } } as unknown as EphemeralAnswer;

  it('is the same one when its screen is mounted again, and a new one once released', () => {
    const first = keptSession(answer);
    expect(keptSession(answer)).toBe(first);
    releaseSession(answer);
    expect(keptSession(answer)).not.toBe(first);
  });
});
