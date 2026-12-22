import { haversineMeters } from '@constroad/shared/obra';
import type { FormField, FormValues, GeoPoint } from './appForms.js';
import { formatFormDate } from './formDates.js';

/**
 * The conditions of the work a field report asks for and the phone already knows (José 12/11, CTL-PIS
 * «Información de control»): the shift by the hour, the weather where the engineer stands and the
 * street under the GPS. They are suggestions: only an empty field is written, and the person edits it.
 */
export type ConditionRole = 'shift' | 'weather' | 'street' | 'temperature' | 'clock';
/** What the server says of a reading: the street and the weather in words; null when it did not arrive. */
export type FieldConditions = { street: string | null; weather: string | null };

/** Portal's names in its report forms, while they carry no `x-input` (an older Lilachat refuses one it does not know). */
const ROLE_BY_NAME: Record<string, ConditionRole> = { turno: 'shift', clima: 'weather', tramo: 'street' };
const MORNING_FROM = 5;
const AFTERNOON_FROM = 12;
const NIGHT_FROM = 18;

/** The fields to fill and what goes in each, by the app's `x-input` or by Portal's name. */
export function conditionKindsOf(fields: readonly FormField[]): Record<string, ConditionRole> {
  const kinds: Record<string, ConditionRole> = {};
  for (const field of fields) {
    const role = field.condition ?? ROLE_BY_NAME[field.name];
    if (role && fitsRole(field, role)) kinds[field.name] = role;
  }
  return kinds;
}

/** A number takes the temperature, an hour takes the clock, a text or a choice the rest. */
function fitsRole(field: FormField, role: ConditionRole): boolean {
  if (role === 'temperature') return field.kind === 'number';
  if (role === 'clock') return field.kind === 'date' && field.mode === 'time';
  return field.kind === 'text' || field.kind === 'choice';
}

const DEGREES = /(-?\d+(?:\.\d+)?)\s*°C/;
/** «Nublado · 18 °C» → 18: the ambient temperature the weather already brings. */
export function temperatureOf(weather: string | null): number | null {
  const found = weather ? DEGREES.exec(weather) : null;
  return found ? Math.round(Number(found[1])) : null;
}

export function shiftOf(at: Date): string {
  const hour = at.getHours();
  if (hour >= MORNING_FROM && hour < AFTERNOON_FROM) return 'Mañana';
  return hour >= AFTERNOON_FROM && hour < NIGHT_FROM ? 'Tarde' : 'Noche';
}

/** The WMO weather codes Open-Meteo answers, in words an engineer writes. */
const SKY: ReadonlyArray<[readonly number[], string]> = [
  [[0], 'Despejado'],
  [[1, 2], 'Parcialmente nublado'],
  [[3], 'Nublado'],
  [[45, 48], 'Neblina'],
  [[51, 53, 55, 56, 57], 'Llovizna'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Lluvia'],
  [[71, 73, 75, 77, 85, 86], 'Nieve'],
  [[95, 96, 99], 'Tormenta'],
];

/** «Nublado · 18 °C»; an unknown code says only the temperature. */
export function weatherLabelOf(code: number, temperatureC?: number): string {
  const sky = SKY.find(([codes]) => codes.includes(code))?.[1];
  const degrees = temperatureC === undefined || !Number.isFinite(temperatureC) ? null : `${Math.round(temperatureC)} °C`;
  return [sky, degrees].filter(Boolean).join(' · ');
}

const normalize = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '';

/** A choice takes the option whose label or value starts the way the suggestion does; a text takes it whole. */
function valueFor(field: FormField, suggestion: string): string | number | null {
  if (field.kind === 'number') return Number(suggestion);
  if (field.kind !== 'choice') return suggestion;
  const wanted = normalize(suggestion.split(' · ')[0] ?? suggestion);
  const option = field.options.find((one) => normalize(one.label) === wanted || normalize(one.value) === wanted || wanted.startsWith(normalize(one.label)));
  return option ? option.value : null;
}

/** What to write now in the empty fields: the shift always, the street and the weather once the server answered. PURE. */
export function conditionValues(fields: readonly FormField[], values: FormValues, input: { now: Date; conditions: FieldConditions | null }): FormValues {
  const kinds = conditionKindsOf(fields);
  const weather = input.conditions?.weather ?? null;
  const degrees = temperatureOf(weather);
  const known: Record<ConditionRole, string | null> = { shift: shiftOf(input.now), weather, street: input.conditions?.street ?? null, temperature: degrees === null ? null : String(degrees), clock: formatFormDate(input.now, 'time') };
  const filled: FormValues = {};
  for (const field of fields) {
    const role = kinds[field.name];
    const suggestion = role ? known[role] : null;
    if (!suggestion || !isEmpty(values[field.name])) continue;
    const value = valueFor(field, suggestion);
    if (value !== null && value !== '') filled[field.name] = value;
  }
  return filled;
}

/** Whether the form asks for something only the reading gives: then the phone is asked where it is. */
export const needsReading = (fields: readonly FormField[], values: FormValues): boolean =>
  Object.entries(conditionKindsOf(fields)).some(([name, role]) => role !== 'shift' && role !== 'clock' && isEmpty(values[name]));

type FillRun = {
  fields: readonly FormField[];
  /** The values now: what the person typed meanwhile wins. */
  current: () => FormValues;
  fill: (next: FormValues) => void;
  /** Where the phone is; nothing when it does not say. */
  locate: () => Promise<{ lat?: number; lng?: number }>;
  ask: (point: { lat: number; lng: number; precision: number }) => Promise<FieldConditions | null>;
  /** False once the form closed: nothing is written after. */
  open: () => boolean;
};

/** The shift at once, then the street and the weather of the reading: the APK's and the web's hooks run this. */
export async function fillConditions(run: FillRun): Promise<void> {
  if (Object.keys(conditionKindsOf(run.fields)).length === 0) return;
  const now = new Date();
  const atOnce = conditionValues(run.fields, run.current(), { now, conditions: null });
  if (Object.keys(atOnce).length) run.fill(atOnce);
  if (!needsReading(run.fields, run.current())) return;
  const place = await run.locate();
  if (!run.open() || place.lat === undefined || place.lng === undefined) return;
  const conditions = await run.ask({ lat: place.lat, lng: place.lng, precision: 0 });
  if (!run.open() || !conditions) return;
  const arrived = conditionValues(run.fields, { ...run.current(), ...atOnce }, { now, conditions });
  if (Object.keys(arrived).length) run.fill(arrived);
}

type LatestForm = { current: { fields: readonly FormField[]; values: FormValues; fill: (next: FormValues) => void; ask?: FillRun['ask'] } };

/** The effect of both sides' hook: runs `fillConditions` for the form now open, and the cleanup stops it. */
export function subscribeConditionsFill(latest: LatestForm, locate: FillRun['locate']): () => void {
  let open = true;
  const ask = latest.current.ask;
  if (ask) void fillConditions({ fields: latest.current.fields, current: () => latest.current.values, fill: (next) => latest.current.fill(next), locate, ask, open: () => open });
  return () => {
    open = false;
  };
}

/** The last reading the server answered, kept on the device for a site without signal (lilachat 22/12). */
export type KeptConditions = { lat: number; lng: number; at: number; conditions: FieldConditions };
export type ConditionsStore = { read: () => Promise<KeptConditions | null>; write: (kept: KeptConditions) => Promise<void> };
/** The street is the one under the GPS: a kept one holds only this close. */
export const KEPT_STREET_REACH_M = 150;
/** The weather of the same part of town. */
export const KEPT_WEATHER_REACH_M = 5_000;
/** And of the same morning or afternoon. */
export const KEPT_FOR_MS = 3 * 3_600_000;

/** What a kept reading still says of this point and hour; null when nothing holds. PURE. */
export function keptConditionsFor(kept: KeptConditions | null, point: { lat: number; lng: number }, now: number): FieldConditions | null {
  if (!kept || now - kept.at > KEPT_FOR_MS) return null;
  const distance = haversineMeters(kept, point);
  const street = distance <= KEPT_STREET_REACH_M ? kept.conditions.street : null;
  const weather = distance <= KEPT_WEATHER_REACH_M ? kept.conditions.weather : null;
  return street || weather ? { street, weather } : null;
}

/** The server's lookup that keeps each answer and, without signal, answers with the kept one. */
export function withKeptConditions(ask: (point: GeoPoint) => Promise<FieldConditions | null>, store: ConditionsStore, now: () => number = Date.now): (point: GeoPoint) => Promise<FieldConditions | null> {
  return async (point) => {
    const answered = await ask(point).catch(() => null);
    if (answered && (answered.street || answered.weather)) {
      await store.write({ lat: point.lat, lng: point.lng, at: now(), conditions: answered }).catch(() => undefined);
      return answered;
    }
    return keptConditionsFor(await store.read().catch(() => null), point, now()) ?? answered;
  };
}
