import { formFields, liveSelfieFieldOf, validateFormValues, type AppForm, type FormField, type FormValues } from './appForms.js';
import { isBlankAnswer } from './appFormSections.js';
import { SIGNING_FORM_ID, STEP_FORM_PRESETS, type StepFormPreset, type StepPreset } from './stepFormPresets.js';

/**
 * A form asked one question per screen (José 16/12): which question comes next, what stays answered above, and what a
 * change sends back to be asked. PURE: the app and the web draw with it; the schema still rules what is valid.
 */
export type FormStep = Omit<StepPreset, 'fields'> & {
  /** Its first field's name, stable while the form reloads. */
  key: string;
  fields: FormField[];
  /** Its field has not come yet: the app sends it once another answer reloads the form. */
  waiting?: true;
};
export type StepState = {
  values: FormValues;
  /** The steps the person answered: what the form brings filled is shown, never skipped. */
  confirmed: readonly string[];
  /** The step open by hand: from the pills, the review or the back arrow. */
  editing: string | null;
};
export const STEPS_START: Omit<StepState, 'values'> = { confirmed: [], editing: null };

const presetOf = (form: Pick<AppForm, 'id' | 'compact'>): StepFormPreset | null => (form.compact || !Object.hasOwn(STEP_FORM_PRESETS, form.id) ? null : STEP_FORM_PRESETS[form.id]!);
const namesOf = (step: Pick<FormStep, 'fields'>): string[] => step.fields.map((field) => field.name);
/** A list of rows and a place have no one-question screen. */
const canBeAsked = (field: FormField): boolean => field.kind !== 'list' && field.kind !== 'location';

/** How a form is asked by steps; `null` for every other one, the signing included. */
export function stepFormOf(form: AppForm): StepFormPreset | null {
  const preset = presetOf(form);
  if (!preset) return null;
  const fields = formFields(form);
  const known = preset.steps.some((step) => step.fields.some((name) => fields.some((field) => field.name === name)));
  return known && fields.every((field) => canBeAsked(field) || !field.required) ? preset : null;
}

/** The attendance José approved: who, then one tap that takes the photo and signs. */
export const isSigningForm = (form: AppForm): boolean => form.id === SIGNING_FORM_ID && !form.compact && liveSelfieFieldOf(formFields(form)) !== null;
/** A form drawn on its own page, with its closing screen: the steps or the signing. */
export const isStepForm = (form: AppForm | undefined): boolean => Boolean(form && (isSigningForm(form) || stepFormOf(form)));

function presetStep(step: StepPreset, fields: readonly FormField[], reloads: boolean): FormStep[] {
  const { fields: names, ...look } = step;
  const own = names.flatMap((name) => fields.find((field) => field.name === name) ?? []);
  if (own.length) return [{ ...look, key: names[0]!, fields: own }];
  return step.arrivesLater && reloads ? [{ ...look, key: names[0]!, fields: [], waiting: true }] : [];
}

/** The questions of this form, in order: the list's own, then any other required field of the schema. */
export function stepsOf(preset: StepFormPreset, fields: readonly FormField[]): FormStep[] {
  const reloads = fields.some((field) => field.refresh);
  const steps = preset.steps.flatMap((step) => presetStep(step, fields, reloads));
  const asked = new Set(steps.flatMap(namesOf));
  const rest = fields.filter((field) => field.required && !asked.has(field.name) && canBeAsked(field));
  return [...steps, ...rest.map((field): FormStep => ({ key: field.name, fields: [field], question: field.label, label: field.label }))];
}

/** What the last screen also asks: the optional fields no step took. */
export function reviewFieldsOf(steps: readonly FormStep[], fields: readonly FormField[]): FormField[] {
  const asked = new Set(steps.flatMap(namesOf));
  return fields.filter((field) => !asked.has(field.name) && canBeAsked(field));
}

/** The errors of one question with these answers; a target needs one of its lists, whatever the schema says. */
export function stepErrorsOf(step: FormStep, values: FormValues): Record<string, string> {
  const checked = validateFormValues(step.fields, values);
  const errors = checked.ok ? {} : checked.errors;
  if (step.look !== 'target') return errors;
  const given = namesOf(step).filter((name) => !isBlankAnswer(values[name]));
  return given.length ? Object.fromEntries(Object.entries(errors).filter(([name]) => given.includes(name))) : { [step.key]: 'Elige una opción.' };
}

export const stepIsReady = (step: FormStep, state: StepState): boolean => !step.waiting && state.confirmed.includes(step.key) && Object.keys(stepErrorsOf(step, state.values)).length === 0;

/** The question on screen; `null` is the review. */
export function currentStep(steps: readonly FormStep[], state: StepState): FormStep | null {
  return steps.find((step) => step.key === state.editing) ?? steps.find((step) => !stepIsReady(step, state)) ?? null;
}

const without = (values: FormValues, names: readonly string[]): FormValues => Object.fromEntries(Object.entries(values).filter(([name]) => !names.includes(name)));

/** The answer of a question: it moves on to the next one missing; what depends on it goes, the rest stays. */
export function answerStep(steps: readonly FormStep[], state: StepState, step: FormStep, answer: FormValues): StepState {
  const changed = Object.keys(answer).filter((name) => JSON.stringify(answer[name]) !== JSON.stringify(state.values[name]));
  const orphans = steps.filter((other) => other.dependsOn && changed.includes(other.dependsOn));
  const unpicked = step.look === 'target' ? namesOf(step).filter((name) => !(name in answer)) : [];
  const gone = [...orphans.flatMap((other) => (other.waiting ? [other.key] : namesOf(other))), ...unpicked];
  const lost = new Set(orphans.map((other) => other.key));
  return {
    values: { ...without(state.values, gone), ...answer },
    confirmed: [...state.confirmed.filter((key) => key !== step.key && !lost.has(key)), step.key],
    editing: null,
  };
}

export const openStep = (state: StepState, key: string): StepState => ({ ...state, editing: key });

/** One question up; `null` from the first one: the form closes. */
export function goBack(steps: readonly FormStep[], state: StepState): StepState | null {
  const current = currentStep(steps, state);
  const index = current ? steps.indexOf(current) : steps.length;
  return index > 0 ? openStep(state, steps[index - 1]!.key) : null;
}

/** What the app refused opens its question; an error of the whole form, or of the review, stays there. */
export function openStepOfErrors(steps: readonly FormStep[], state: StepState, errors: Readonly<Record<string, string>>): StepState {
  const refused = steps.find((step) => namesOf(step).some((name) => name in errors));
  return refused ? openStep(state, refused.key) : state;
}

/** How far the person is, 0 to 1: the review is the last stretch. */
export function stepProgress(steps: readonly FormStep[], state: StepState): number {
  const current = currentStep(steps, state);
  return ((current ? steps.indexOf(current) : steps.length) + 1) / (steps.length + 1);
}
