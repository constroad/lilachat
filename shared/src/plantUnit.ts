import type { DispatchDriver, DispatchFile, DispatchTruck, MissingField, PlantDispatch } from './plantDispatch.js';

/** One unit from «Comenzar» to «Terminar» (prototype `unidad`): its steps, what is missing and what is confirmed. PURE. */
export type UnitStep = 1 | 2 | 3;
export const UNIT_STEPS: readonly { step: UnitStep; label: string }[] = [
  { step: 1, label: 'Transporte' },
  { step: 2, label: 'Conductor' },
  { step: 3, label: 'Evidencias' },
];

/** «24.21 m³»: Portal measures a truck to the micron; a person reads two decimals at most (Test 22/12). */
export const cubicLine = (m3: number): string => `${Math.round(m3 * 100) / 100} m³`;
/** «15 m³ · MAC-2»: what the unit carries, on its header and its card. */
export const loadOf = (dispatch: Pick<PlantDispatch, 'm3' | 'mix'>): string => [cubicLine(dispatch.m3), dispatch.mix].filter(Boolean).join(' · ');

/** The unit's title: by its load while it waits or loads, by its plate once it left (Test, 17/12: «1 m³» did not say which truck). */
export const unitTitle = (dispatch: PlantDispatch): string => (dispatch.state === 'dispatched' && dispatch.truck ? dispatch.truck.plate : loadOf(dispatch));

const hasDriver = (dispatch: PlantDispatch) => dispatch.driver?.complete === true;

/** Where the person left it: opening it again goes to what is missing. */
export function unitStepNow(dispatch: PlantDispatch): UnitStep {
  if (!dispatch.truck) return 1;
  return hasDriver(dispatch) ? 3 : 2;
}

/** Portal decides (`falta`): the phone never finishes on its own idea of what is complete. */
export const canFinish = (dispatch: Pick<PlantDispatch, 'state' | 'missing'>): boolean => dispatch.state === 'progress' && dispatch.missing.length === 0;

export const stepIsDone = (dispatch: PlantDispatch, step: UnitStep): boolean => (step === 1 ? Boolean(dispatch.truck) : step === 2 ? hasDriver(dispatch) : canFinish(dispatch));

/** A step opens once the ones before it are done. */
export const canOpenStep = (dispatch: PlantDispatch, step: UnitStep): boolean => step <= unitStepNow(dispatch);

export type CheckRow = { label: string; value: string; done: boolean };
const files = (count: number) => `${count} ${count === 1 ? 'archivo' : 'archivos'}`;
export const truckLine = (truck: DispatchTruck): string => `${truck.plate}, ${truck.measured && truck.m3 !== null ? cubicLine(truck.m3) : 'sin cubicaje'}`;

export function unitChecks(dispatch: PlantDispatch): CheckRow[] {
  const { truck, driver, temperature, evidenceCount } = dispatch;
  return [
    { label: 'Transporte', value: truck ? truckLine(truck) : 'Falta', done: Boolean(truck) },
    { label: 'Conductor', value: driver ? (driver.complete ? driver.name : `${driver.name}, faltan datos`) : 'Falta', done: hasDriver(dispatch) },
    { label: 'Temperatura', value: temperature === null ? 'Falta' : `${temperature} °C`, done: temperature !== null },
    { label: 'Evidencias', value: evidenceCount ? files(evidenceCount) : 'Falta', done: evidenceCount > 0 },
  ];
}

/** The last look before it leaves (prototype `salida`). The company is drawn above, on its own chip. */
export function finishRows(dispatch: PlantDispatch): { label: string; value: string }[] {
  return [
    { label: 'Unidad', value: dispatch.truck ? truckLine(dispatch.truck) : '' },
    { label: 'Conductor', value: dispatch.driver?.name ?? '' },
    { label: 'Carga', value: [loadOf(dispatch), ...(dispatch.temperature === null ? [] : [`${dispatch.temperature} °C`])].join(' · ') },
    { label: 'Evidencias', value: files(dispatch.evidenceCount) },
  ];
}

/** What still stops it, in Portal's words, under the greyed button. */
export const missingLine = (missing: readonly MissingField[]): string => missing.map((one) => one.text).join('. ');

/** Under «Terminar despacho». What is still going up stops nothing: it lands by itself, also once the truck left (José 17/12). */
export function finishLine(dispatch: PlantDispatch, uploading: number): string {
  if (!canFinish(dispatch)) return uploading && dispatch.missing.every((one) => one.field === 'evidencia') ? 'Subiendo la primera foto…' : missingLine(dispatch.missing);
  if (uploading) return uploading === 1 ? '1 archivo sigue subiendo solo' : `${uploading} archivos siguen subiendo solos`;
  return 'Se genera el vale y se avisa al grupo';
}

/* Temperature */
export const TEMPERATURE_START = 140;
const TEMPERATURE_MIN = 80;
const TEMPERATURE_MAX = 200;
export const temperatureIsValid = (value: number): boolean => Number.isFinite(value) && value >= TEMPERATURE_MIN && value <= TEMPERATURE_MAX;
export const temperatureStep = (value: number, by: 1 | -1): number => Math.min(TEMPERATURE_MAX, Math.max(TEMPERATURE_MIN, value + by));

/** A number typed by hand («146», «146,5»); null when it is not a mix's temperature. */
export function typedTemperature(text: string): number | null {
  const value = text.trim() ? Number(text.trim().replace(',', '.')) : Number.NaN;
  return temperatureIsValid(value) ? value : null;
}

/** What the thermometer's photo said. Always a proposal: the person confirms or corrects it (José 16/12). */
export function temperatureReading(answer: unknown): { value: number | null; message: string } {
  const { temperature_c: read, reason } = (answer && typeof answer === 'object' ? answer : {}) as { temperature_c?: unknown; reason?: unknown };
  if (typeof read === 'number' && temperatureIsValid(read)) return { value: read, message: '' };
  return { value: null, message: READING_FAILED[String(reason)] ?? 'No pudimos leer el número. Escríbelo.' };
}
const READING_FAILED: Record<string, string> = {
  not_thermometer: 'No vemos el termómetro en la foto. Toma otra o escribe el número.',
  other_unit: 'El termómetro está en °F. Escribe la temperatura en °C.',
  unavailable: 'Escribe el número que marca el termómetro.',
};

/**
 * What the temperature's sheet holds. A reading can be wrong (1 of 22 with real photos, agentes 16/12): it only
 * fills what nobody wrote, and nothing is saved until the person says so.
 */
export type TemperatureDraft = { typed: string; read: number | null; touched: boolean };
/** By hand it starts at a mix's usual; beside a photo it starts empty, so nobody confirms a number it does not show. */
export const temperatureDraft = (saved: number | null, beside: 'photo' | 'nothing'): TemperatureDraft => ({ typed: beside === 'photo' ? '' : String(saved ?? TEMPERATURE_START), read: null, touched: false });
export const temperatureTyped = (draft: TemperatureDraft, typed: string): TemperatureDraft => ({ ...draft, typed, touched: true });
export const temperatureStepped = (draft: TemperatureDraft, by: 1 | -1): TemperatureDraft => {
  const value = typedTemperature(draft.typed);
  return temperatureTyped(draft, String(value === null ? TEMPERATURE_START : temperatureStep(value, by)));
};
/** It came late and somebody already wrote: what was written stays. */
export const temperatureRead = (draft: TemperatureDraft, read: number): TemperatureDraft => (draft.touched ? draft : { typed: String(read), read, touched: false });
export function temperatureToSave(draft: TemperatureDraft): { value: number; source: 'photo' | 'manual' } | null {
  const value = typedTemperature(draft.typed);
  return value === null ? null : { value, source: value === draft.read ? 'photo' : 'manual' };
}

const FIGURE_DIGITS = 4;
/** «148.5» does not fit where «146» does: it is drawn smaller instead of losing its last digit (Test, 17/12). */
export const figureIsLong = (typed: string): boolean => typed.length > FIGURE_DIGITS;

/** What the sheet says for a draft: a reading asks for a yes, a number by hand is saved. */
export function temperatureWords(draft: TemperatureDraft): { title: string; button: string; save: ReturnType<typeof temperatureToSave> } {
  const save = temperatureToSave(draft);
  if (!save) return { title: 'Temperatura de salida', button: 'Escribe entre 80 y 200 °C', save };
  return save.source === 'photo' ? { title: `¿Marca ${save.value} °C?`, button: `Sí, ${save.value} °C`, save } : { title: 'Temperatura de salida', button: `Guardar ${save.value} °C`, save };
}

/** `shot`: the thermometer's photo and what is being read from it. `keep` sends it to Portal: only once its number was saved. */
export type ThermometerShot = { preview: string; reading: Promise<{ value: number | null; message: string }>; keep(): void };
const SHOWS_READING_MS = 1_000;
/** Says it is being read only when it takes: turned off it answers at once, and nobody sees a wait that leads nowhere. Returns how to stop. */
export function watchReading({ reading }: Pick<ThermometerShot, 'reading'>, show: { hint: (text: string) => void; read: (value: number) => void; /** It is being worked out right now: something has to move (José 17/12). */ busy?: (on: boolean) => void }): () => void {
  let here = true;
  show.hint('');
  show.busy?.(true);
  const slow = setTimeout(() => show.hint('Leyendo el número… También puedes escribirlo.'), SHOWS_READING_MS);
  void reading.then(({ value, message }) => {
    clearTimeout(slow);
    if (!here) return;
    show.busy?.(false);
    show.hint(message);
    if (value !== null) show.read(value);
  });
  return () => {
    here = false;
    clearTimeout(slow);
  };
}

/* Truck and driver */
export const plateKey = (text: string): string => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
const PLATE_LENGTH = 6;
const PLATE_HALF = 3;

export const matchTrucks = (trucks: readonly DispatchTruck[], typed: string): DispatchTruck[] => trucks.filter((truck) => plateKey(truck.plate).includes(plateKey(typed)));

/** A whole plate nobody registered: it can enter by emergency, marked to be measured later. Null while it is still being typed. */
export function emergencyPlate(trucks: readonly DispatchTruck[], typed: string): string | null {
  const key = plateKey(typed);
  if (key.length !== PLATE_LENGTH || trucks.some((truck) => plateKey(truck.plate) === key)) return null;
  return `${key.slice(0, PLATE_HALF)}-${key.slice(PLATE_HALF)}`;
}

const RECENT_KEPT = 3;
export const withRecentTruck = (recent: readonly string[], truckId: string): string[] => [truckId, ...recent.filter((id) => id !== truckId)].slice(0, RECENT_KEPT);
/** The ones used last on this device that are still in the fleet. */
export const recentTrucks = (trucks: readonly DispatchTruck[], recent: readonly string[]): DispatchTruck[] => recent.flatMap((id) => trucks.find((truck) => truck.id === id) ?? []);

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export const matchDrivers = <T extends DispatchDriver>(drivers: readonly T[], typed: string): T[] => drivers.filter((driver) => fold(driver.name).includes(fold(typed.trim())) || (typed.trim() !== '' && driver.licenseEnd.includes(typed.trim())));
/** Tells apart two people with the same name without showing the whole document. */
export const licenseLine = (driver: DispatchDriver): string => (driver.licenseEnd ? `Licencia terminada en ${driver.licenseEnd}` : 'Sin licencia registrada');

export type NewDriver = { name: string; license: string; phone: string };
const DRIVER_LIMITS = { name: 80, license: 20, phone: 20 } as const;
export function newDriverProblem(driver: NewDriver): string | null {
  if (!driver.name.trim()) return 'Escribe el nombre del conductor.';
  if (!driver.license.trim()) return 'Escribe la licencia.';
  if (!driver.phone.trim()) return 'Escribe el teléfono.';
  const long = (Object.keys(DRIVER_LIMITS) as (keyof NewDriver)[]).some((key) => driver[key].trim().length > DRIVER_LIMITS[key]);
  return long ? 'Un dato es demasiado largo.' : null;
}

/* Photos and videos */
/** Once it left, the last one stays (Portal `ultima_evidencia`): the button is not offered instead of failing. */
export const canRemoveFile = (dispatch: PlantDispatch, files: readonly DispatchFile[]): boolean => dispatch.state !== 'dispatched' || files.length > 1;

/* The plant's closing, with the order's last unit */
export type ClosingDraft = { responsible: string; hadNotes: boolean | null; notes: string };
/** Responsible: who operates in Obrix (José 16/12), and it can be changed. */
export const closingFor = (operator: string): ClosingDraft => ({ responsible: operator, hadNotes: null, notes: '' });
/** What Portal gets: without a name it keeps who operates, and without notes it writes «Sin observaciones». */
export const closingArgs = (draft: ClosingDraft, operator: string): { responsable?: string; observaciones?: string } => ({ ...(draft.responsible.trim() === operator.trim() ? {} : { responsable: draft.responsible.trim() }), ...(draft.hadNotes ? { observaciones: draft.notes.trim() } : {}) });
export const closingIsReady = (draft: ClosingDraft): boolean => draft.responsible.trim() !== '' && draft.hadNotes !== null && (!draft.hadNotes || draft.notes.trim() !== '');
