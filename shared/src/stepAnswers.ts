import type { AppForm, FormField, FormValues } from './appForms.js';
import { isBlankAnswer } from './appFormSections.js';
import type { KnownAnswer } from './formExtras.js';
import { formatFormDate, parseFormDate } from './formDates.js';
import { moneyOf } from './serviceBilling.js';
import { chipLabelOf } from './signingForm.js';
import { reviewFieldsOf, type FormStep } from './stepForms.js';
import type { StepFormPreset } from './stepFormPresets.js';

/** The words of a form by steps: its answers in short, its questions, its review and its closing. PURE: the app and the web. */
export type FormFileInfo = { name?: string; mime: string };
type Context = { now: Date; /** The files picked here, by the id the form carries. */ files: Readonly<Record<string, FormFileInfo>>; /** What the place already knew. */ known?: readonly KnownAnswer[] };
type ChoiceField = Extract<FormField, { kind: 'choice' }>;

const PDF = 'application/pdf';
export const isPdfFile = (file: FormFileInfo | undefined): boolean => file?.mime === PDF;

const photosText = (count: number): string => (count === 1 ? '1 foto' : `${count} fotos`);

/** «Hoy, 16/12», «15/12/2026», «Hoy, 8:14». */
function dateText(field: Extract<FormField, { kind: 'date' }>, value: unknown, now: Date): string {
  const at = parseFormDate(value, field.mode, now);
  if (!at) return '';
  const [year, month, day] = formatFormDate(at, 'date').split('-');
  const clock = formatFormDate(at, 'time').replace(/^0/, '');
  if (field.mode === 'time') return clock;
  const isToday = formatFormDate(at, 'date') === formatFormDate(now, 'date');
  if (field.mode === 'date') return isToday ? `Hoy, ${day}/${month}` : `${day}/${month}/${year}`;
  return isToday ? `Hoy, ${clock}` : `${day}/${month}/${year}, ${clock}`;
}

/** One field's answer as it is read back to the person; empty when there is none. */
export function fieldText(field: FormField, value: unknown, context: Context): string {
  if (isBlankAnswer(value)) return '';
  switch (field.kind) {
    case 'choice': return field.options.find((option) => option.value === value)?.label ?? '';
    case 'number': return `${String(value)}${field.unit ? ` ${field.unit}` : ''}`;
    case 'date': return dateText(field, value, context.now);
    case 'photo': return Array.isArray(value) ? photosText(value.length) : isPdfFile(context.files[String(value)]) ? (context.files[String(value)]?.name ?? 'PDF') : 'Foto';
    case 'check': return value === true ? 'Sí' : 'No';
    case 'multi': return field.options.filter((option) => Array.isArray(value) && value.includes(option.value)).map((option) => option.label).join(', ');
    default: return String(value);
  }
}

const moneyText = (value: unknown): string => {
  const amount = Number(cleanAmount(String(value ?? '')));
  return amount > 0 ? moneyOf(amount) : '';
};

/** The field that answers for a step: the centimeters over their photo, the list picked of a target. */
function mainField(step: FormStep, values: FormValues): FormField | undefined {
  if (step.look === 'gauge') return step.fields.find((field) => field.kind === 'number') ?? step.fields[0];
  if (step.look === 'target') return step.fields.find((field) => !isBlankAnswer(values[field.name])) ?? step.fields[0];
  return step.fields[0];
}

export function answerText(step: FormStep, values: FormValues, context: Context): string {
  const field = mainField(step, values);
  if (!field) return '';
  return step.look === 'card' && field.kind === 'number' ? moneyText(values[field.name]) : fieldText(field, values[field.name], context);
}

/** «Servicio» or «Proyecto», by the list the person picked from. */
export function stepLabel(step: FormStep, values: FormValues): string {
  return step.look === 'target' ? (mainField(step, values)?.label ?? step.label) : step.label;
}

/** How far the reading of this step's photo is; `null`: it was not read, so everything is typed. */
/** `waiting`: going up, or a quick answer on its way; only a reading that takes its time says «Leyendo…». */
export type ReadingPhase = 'waiting' | 'reading' | 'read' | null;

export function stepQuestion(step: FormStep, values: FormValues, phase: ReadingPhase): string {
  if (step.look === 'voucher') return phase === 'reading' ? 'Leyendo el voucher…' : phase === 'waiting' ? 'Guardando el voucher…' : step.question;
  if (step.look === 'card') return phase === 'read' ? 'Revisa lo que leímos' : step.question;
  if (step.look !== 'gauge') return step.question;
  if (phase === 'reading') return 'Leyendo la wincha…';
  if (step.fields.some((field) => field.kind === 'photo' && isBlankAnswer(values[field.name]))) return step.question;
  const level = answerText(step, values, { now: new Date(0), files: {} });
  return phase === 'read' && level ? `¿La wincha marca ${level}?` : '¿Cuánto marca la wincha?';
}

export type ReviewRow = { /** The step «Cambiar» opens. */ key: string; label: string; text: string; /** A field changed right there, with no step of its own. */ field?: string; sub?: string; /** Read only: the place brought it. */ fixed?: true };

const cardRest = (step: FormStep, values: FormValues, context: Context): ReviewRow[] => {
  const textOf = (name: string, missing: string) => {
    const field = step.fields.find((one) => one.name === name);
    return field ? [fieldText(field, values[name], context) || missing] : [];
  };
  const parts = [...textOf('fecha', 'sin fecha'), ...textOf('metodo', 'sin medio'), ...textOf('referencia', 'sin número')];
  return parts.length ? [{ key: step.key, label: 'Fecha, medio y operación', text: parts.join(', ') }] : [];
};

/** «Revisa y guarda»: each answer, then the optional ones with a value of their own. A long text is written there, not listed. */
export function reviewRows(preset: StepFormPreset, steps: readonly FormStep[], fields: readonly FormField[], values: FormValues, context: Context): ReviewRow[] {
  const own = steps.map((step) => ({ key: step.key, label: stepLabel(step, values), text: answerText(step, values, context) }));
  const known = (context.known ?? []).map(({ name, label, text, sub }): ReviewRow => ({ key: name, label, text, ...(sub ? { sub } : {}), fixed: true }));
  const rest = steps.filter((step) => step.look === 'card').flatMap((step) => cardRest(step, values, context));
  const dates = reviewFieldsOf(steps, fields).filter((field) => field.kind === 'date');
  return [...own, ...known, ...rest, ...dates.map((field) => ({ key: field.name, label: preset.review?.[field.name]?.label ?? field.label, text: fieldText(field, values[field.name], context) || 'Elegir', field: field.name }))];
}

const DECIMALS = /[.,](\d{1,2})$/;
/** An amount as it is typed or pasted («S/ 4,500.00», «12,5») as the number the app reads. */
export function cleanAmount(typed: string): string {
  const text = typed.replace(/[^\d.,]/g, '');
  const decimals = DECIMALS.exec(text)?.[1];
  const whole = (decimals ? text.slice(0, -decimals.length - 1) : text).replace(/[.,]/g, '');
  return decimals ? `${whole || '0'}.${decimals}` : whole;
}

/** The minus and the plus beside the centimeters. */
export function centimetersStep(value: unknown, delta: number, limits: { min?: number; max?: number }): string {
  const current = Number(String(value ?? '').replace(',', '.')) || 0;
  return String(Math.min(limits.max ?? Infinity, Math.max(limits.min ?? 0, current + delta)));
}

export type SigningChoice = { value: string; label: string; state: 'picked' | 'open' | 'signed'; time?: string };

/**
 * The marks of a signing, side by side: what is signed with its hour, what can be signed now and what is picked. A mark
 * the app still allows can be signed, though it was already (a second shift). With no state of the day, all are open.
 */
export function signingChoices(field: ChoiceField, picked: unknown): SigningChoice[] {
  const open = field.options.filter((option) => !option.disabled);
  const signed = (field.signed ?? []).filter((mark) => !open.some((option) => option.value === mark.value));
  const last = new Map(signed.map((mark) => [mark.value, mark]));
  const labelFor = (value: string) => chipLabelOf({ value, label: field.options.find((option) => option.value === value)?.label ?? `${value.charAt(0).toUpperCase()}${value.slice(1)}` });
  const choices: SigningChoice[] = [
    ...[...last.values()].map((mark): SigningChoice => ({ value: mark.value, label: labelFor(mark.value), state: 'signed', time: mark.time })),
    ...open.map((option): SigningChoice => ({ value: option.value, label: chipLabelOf(option), state: option.value === picked ? 'picked' : 'open' })),
  ];
  return choices.sort((one, other) => markOrder(one.value) - markOrder(other.value));
}
/** The order of a working day; a mark of another app keeps its place after them. */
const DAY_ORDER = ['ingreso', 'refrigerio', 'retorno', 'salida'];
const markOrder = (value: string): number => (DAY_ORDER.includes(value) ? DAY_ORDER.indexOf(value) : DAY_ORDER.length);

/**
 * The lists on screen are still those of another answer (the first owner's materials): the form has to come back with
 * the one picked, which agentes writes as that field's `default`.
 */
export const listsAreStale = (fields: readonly FormField[], values: FormValues): boolean =>
  fields.some((field) => field.refresh && !isBlankAnswer(values[field.name]) && String(field.initial ?? '') !== String(values[field.name]));

/** The last answers of each form, kept on the device: «El último que usaste». */
export type RecentPicks = Record<string, Record<string, string[]>>;
const RECENT_KEPT = 3;

export function recentPicks(memory: RecentPicks, form: string, field: string): string[] {
  const kept: unknown = memory[form]?.[field];
  return Array.isArray(kept) ? kept.filter((one): one is string => typeof one === 'string').slice(0, RECENT_KEPT) : [];
}

export function rememberPicks(memory: RecentPicks, form: string, values: FormValues, names: readonly string[]): RecentPicks {
  const own = names.flatMap((name) => {
    const value = values[name];
    if (typeof value !== 'string' || !value.trim()) return [];
    return [[name, [value.trim(), ...recentPicks(memory, form, name).filter((one) => one !== value.trim())].slice(0, RECENT_KEPT)] as const];
  });
  return { ...memory, [form]: { ...memory[form], ...Object.fromEntries(own) } };
}

/** What the closing screen says was saved. */
export function doneLines(form: Pick<AppForm, 'id'>, steps: readonly FormStep[], values: FormValues, context: Context): string[] {
  const said = (key: string) => {
    const step = steps.find((one) => one.key === key);
    return step ? answerText(step, values, context) : '';
  };
  if (form.id === 'registrar_medida_tanque') return [[said('tanqueId'), said('fotos')].filter(Boolean).join(' en ')];
  if (form.id === 'registrar_recepcion_material') return [[said('m3'), said('materialId')].filter(Boolean).join(' de '), [said('duenoId'), said('fletero') && `placa ${said('fletero')}`].filter(Boolean).join(', ')].filter(Boolean);
  return [said('monto'), said('servicioId') || (context.known?.[0]?.text ?? '')].filter(Boolean);
}
