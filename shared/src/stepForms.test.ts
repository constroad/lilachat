import { describe, expect, it } from 'vitest';
import type { AppForm, FormSchemaProperty, FormValues } from './appForms.js';
import { formFields } from './appForms.js';
import { answerStep, currentStep, goBack, isStepForm, openStep, openStepOfErrors, reviewFieldsOf, stepFormOf, stepIsReady, stepsOf, type StepState } from './stepForms.js';

const ID = (n: number) => String(n).padStart(24, '0');
const records = (...names: string[]) => names.map((title, index) => ({ const: ID(index + 1), title }));
const form = (id: string, properties: Record<string, FormSchemaProperty>, required: string[]): AppForm => ({ id, title: 'De la app', schema: { type: 'object', properties, required } });
const photos = { type: 'array', 'x-input': 'photo', minItems: 1, maxItems: 6, title: 'Fotos' } as FormSchemaProperty;

const OWNER = { type: 'string', title: '¿De quién es?', oneOf: records('Constroad', 'Globofast'), 'x-refresh': true } as FormSchemaProperty;
const REST = { fletero: { type: 'string', title: 'Fletero o placa', maxLength: 60 }, m3: { type: 'number', title: 'Cubos', exclusiveMinimum: 0, maximum: 500, 'x-unit': 'm³' }, fotos: photos, fecha: { type: 'string', format: 'date', title: 'Fecha' }, nota: { type: 'string', title: 'Observación', maxLength: 300 } } as Record<string, FormSchemaProperty>;
/** As agentes opens it: the lists that depend on the owner are not there yet. */
const materialOpened = form('registrar_recepcion_material', { duenoId: OWNER, ...REST }, ['duenoId', 'fletero', 'm3', 'fotos']);
const material = form('registrar_recepcion_material', { duenoId: OWNER, materialId: { type: 'string', title: 'Material', oneOf: records('Arena', 'Piedra') }, transportistaId: { type: 'string', title: 'Transportista', oneOf: records('Ríos') }, canteraId: { type: 'string', title: 'Cantera', oneOf: records('San Martín') }, ...REST }, ['duenoId', 'materialId', 'transportistaId', 'canteraId', 'fletero', 'm3', 'fotos']);
const tank = form('registrar_medida_tanque', { tanqueId: { type: 'string', oneOf: records('Tanque 1', 'Tanque 2') }, evento: { type: 'string', enum: ['medida', 'recarga', 'ajuste'] }, nivelCm: { type: 'number', minimum: 0, maximum: 2000, 'x-unit': 'cm' }, fotos: photos, nota: { type: 'string', minLength: 1, maxLength: 300 } as FormSchemaProperty, medidoEn: { type: 'string', format: 'date-time' } }, ['tanqueId', 'evento', 'nivelCm', 'fotos', 'nota']);
const paymentFields = { servicioId: { type: 'string', title: 'Servicio', oneOf: records('Av. Los Olivos') }, fecha: { type: 'string', format: 'date' }, monto: { type: 'number', exclusiveMinimum: 0 }, metodo: { type: 'string', maxLength: 60 }, referencia: { type: 'string', maxLength: 60 }, nota: { type: 'string', maxLength: 300 }, voucherUrl: { type: 'string', 'x-input': 'photo', 'x-gallery': true } } as Record<string, FormSchemaProperty>;
const payment = form('registrar_pago', paymentFields, ['servicioId', 'fecha', 'monto', 'voucherUrl']);
const paymentWithProject = form('registrar_pago', { ...paymentFields, proyectoId: { type: 'string', title: 'Proyecto', oneOf: records('Planta Lurín') } }, ['fecha', 'monto', 'voucherUrl']);

const keys = (spec: AppForm) => stepsOf(stepFormOf(spec)!, formFields(spec)).map((step) => step.key);
const start = (values: FormValues = {}): StepState => ({ values, confirmed: [], editing: null });
/** Answers the steps of a form in order with these values. */
function walk(spec: AppForm, answers: FormValues[], from: StepState = start()): StepState {
  const steps = stepsOf(stepFormOf(spec)!, formFields(spec));
  return answers.reduce<StepState>((state, values) => answerStep(steps, state, currentStep(steps, state)!, values), from);
}
const asked = (spec: AppForm, state: StepState) => currentStep(stepsOf(stepFormOf(spec)!, formFields(spec)), state)?.key ?? null;
const FULL = [{ duenoId: ID(1) }, { materialId: ID(1) }, { transportistaId: ID(1) }, { canteraId: ID(1) }, { fletero: 'ABC-123' }, { m3: '18' }, { fotos: ['f1'] }];

describe('which forms go by steps', () => {
  it('the three approved ones', () => {
    for (const spec of [material, tank, payment]) expect(isStepForm(spec)).toBe(true);
  });

  it('attendance has its own two screens', () => {
    const signing = form('registrar_asistencia', { empleadoId: { type: 'string', oneOf: records('Ana') }, accion: { type: 'string', enum: ['ingreso', 'salida'] }, ubicacion: { type: 'object', 'x-input': 'location' }, foto: { type: 'string', 'x-input': 'photo' } }, ['empleadoId', 'accion', 'ubicacion', 'foto']);
    expect(stepFormOf(signing)).toBeNull();
    expect(isStepForm(signing)).toBe(true);
    // Without the camera and the place it is not the signing José approved.
    expect(isStepForm(form('registrar_asistencia', { accion: { type: 'string', enum: ['ingreso'] } }, ['accion']))).toBe(false);
  });

  it.each(['registrar_consumo', 'revisar_gasto', 'registrar_horometro', 'cubicar_volquete', 'registrar_movimiento_material', 'ctl_imp'])('%s keeps its sheet', (id) => {
    expect(isStepForm({ ...tank, id })).toBe(false);
  });

  it('a compact report section never does, whatever its id', () => {
    expect(isStepForm({ ...tank, compact: true })).toBe(false);
  });

  it('a form with a required field that no screen can ask for keeps its sheet', () => {
    const withList = form('registrar_pago', { ...paymentFields, partidas: { type: 'array', items: { type: 'object', properties: { monto: { type: 'number' } } } } }, ['monto', 'partidas']);
    expect(isStepForm(withList)).toBe(false);
  });
});

describe('the order of the questions', () => {
  it('material: the owner first', () => {
    expect(keys(material)).toEqual(['duenoId', 'materialId', 'transportistaId', 'canteraId', 'fletero', 'm3', 'fotos']);
  });
  it('tank: the photo and the centimeters are one question', () => {
    expect(keys(tank)).toEqual(['tanqueId', 'evento', 'fotos', 'nota']);
  });
  it('payment: the voucher first, and where it goes at the end', () => {
    expect(keys(payment)).toEqual(['voucherUrl', 'monto', 'servicioId']);
  });
  it('a payment opened from its service does not ask for it', () => {
    const { servicioId: _known, ...rest } = paymentFields;
    expect(keys(form('registrar_pago', rest, ['fecha', 'monto', 'voucherUrl']))).toEqual(['voucherUrl', 'monto']);
  });
  it('a required field this list does not know is asked before the review', () => {
    const grown = form('registrar_medida_tanque', { ...tank.schema.properties, turno: { type: 'string', title: 'Turno', enum: ['día', 'noche'] } }, ['tanqueId', 'turno']);
    const steps = stepsOf(stepFormOf(grown)!, formFields(grown));
    expect(steps.at(-1)).toMatchObject({ key: 'turno', question: 'Turno', label: 'Turno' });
  });
  it('the optional ones wait in the review', () => {
    const fields = formFields(material);
    expect(reviewFieldsOf(stepsOf(stepFormOf(material)!, fields), fields).map((field) => field.name)).toEqual(['fecha', 'nota']);
  });
});

describe('answering', () => {
  it('each answer leads to the next question and the last one to the review', () => {
    expect(asked(material, start())).toBe('duenoId');
    expect(asked(material, walk(material, FULL.slice(0, 1)))).toBe('materialId');
    expect(asked(material, walk(material, FULL))).toBeNull();
  });

  it('what the form brings filled is still shown, not skipped', () => {
    expect(asked(tank, start({ tanqueId: ID(1) }))).toBe('tanqueId');
  });

  it('a step with its required answer missing is not ready', () => {
    const [, , gauge] = stepsOf(stepFormOf(tank)!, formFields(tank));
    expect(stepIsReady(gauge!, { values: { fotos: ['f1'] }, confirmed: ['fotos'], editing: null })).toBe(false);
    expect(stepIsReady(gauge!, { values: { fotos: ['f1'], nivelCm: '0' }, confirmed: ['fotos'], editing: null })).toBe(true);
  });
});

describe('going back and changing', () => {
  const steps = stepsOf(stepFormOf(material)!, formFields(material));
  it('back goes one question up, and out of the first one', () => {
    const state = walk(material, FULL.slice(0, 2));
    const before = goBack(steps, state)!;
    expect(currentStep(steps, before)!.key).toBe('materialId');
    expect(goBack(steps, goBack(steps, before)!)).toBeNull();
    expect(currentStep(steps, goBack(steps, walk(material, FULL))!)!.key).toBe('fotos');
  });

  it('changing one answer returns to where the person was, with the rest', () => {
    const state = answerStep(steps, openStep(walk(material, FULL), 'fletero'), steps[4]!, { fletero: 'XYZ-987' });
    expect(currentStep(steps, state)).toBeNull();
    expect(state.values).toMatchObject({ fletero: 'XYZ-987', materialId: ID(1), m3: '18', fotos: ['f1'] });
  });

  it('another owner asks for the material again and keeps the rest', () => {
    const state = answerStep(steps, openStep(walk(material, FULL), 'duenoId'), steps[0]!, { duenoId: ID(2) });
    expect(currentStep(steps, state)!.key).toBe('materialId');
    expect(state.values.materialId).toBeUndefined();
    expect(state.values).toMatchObject({ transportistaId: ID(1), fletero: 'ABC-123', fotos: ['f1'] });
  });

  it('the same owner picked again changes nothing', () => {
    const state = answerStep(steps, openStep(walk(material, FULL), 'duenoId'), steps[0]!, { duenoId: ID(1) });
    expect(currentStep(steps, state)).toBeNull();
  });
});

describe('the lists that arrive after the owner', () => {
  it('their questions count from the start and wait', () => {
    const steps = stepsOf(stepFormOf(materialOpened)!, formFields(materialOpened));
    expect(steps.map((step) => step.key)).toEqual(keys(material));
    const state = answerStep(steps, start(), steps[0]!, { duenoId: ID(1) });
    expect(currentStep(steps, state)).toMatchObject({ key: 'materialId', waiting: true, fields: [] });
  });
  it('the review is never reached without them', () => {
    const steps = stepsOf(stepFormOf(materialOpened)!, formFields(materialOpened));
    const state: StepState = { values: { duenoId: ID(1), fletero: 'A', m3: 3, fotos: ['f'] }, confirmed: steps.map((step) => step.key), editing: null };
    expect(currentStep(steps, state)!.key).toBe('materialId');
  });
  it('a company without owners (nothing reloads) does not wait for what will not come', () => {
    const { duenoId: _none, ...rest } = materialOpened.schema.properties!;
    expect(keys(form('registrar_recepcion_material', rest, ['fletero', 'm3', 'fotos']))).toEqual(['fletero', 'm3', 'fotos']);
  });
});

describe('a payment to a service or a project', () => {
  const steps = stepsOf(stepFormOf(paymentWithProject)!, formFields(paymentWithProject));
  const target = steps.find((step) => step.look === 'target')!;
  it('one of the two is needed, though the schema asks for neither', () => {
    const state: StepState = { values: {}, confirmed: ['servicioId'], editing: null };
    expect(stepIsReady(target, state)).toBe(false);
    expect(stepIsReady(target, { ...state, values: { proyectoId: ID(1) } })).toBe(true);
  });
  it('picking a project lets the service go', () => {
    const state = answerStep(steps, { values: { servicioId: ID(1) }, confirmed: ['servicioId'], editing: 'servicioId' }, target, { proyectoId: ID(1) });
    expect(state.values.proyectoId).toBe(ID(1));
    expect(state.values.servicioId).toBeUndefined();
  });
});

describe('what the app refuses', () => {
  const steps = stepsOf(stepFormOf(tank)!, formFields(tank));
  it('opens the question of the first refused field', () => {
    expect(openStepOfErrors(steps, start(), { nivelCm: 'Pasa del alto del tanque.' }).editing).toBe('fotos');
  });
  it('an error of the whole form stays in the review', () => {
    const state = walk(tank, [{ tanqueId: ID(1) }, { evento: 'medida' }, { fotos: ['f'], nivelCm: 4 }, { nota: 'x' }]);
    expect(openStepOfErrors(steps, state, { _: 'No se pudo.' })).toEqual(state);
  });
});
