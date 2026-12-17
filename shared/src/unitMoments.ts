import type { PendingUpload } from './dispatchDesk.js';
import { canFinish } from './plantUnit.js';
import type { DispatchFile, PlantDispatch, PlantQueue, QueueCompany } from './plantDispatch.js';
import { productionView } from './plantExtras.js';

/**
 * A truck's photos by the moment they show (José 17/12, like the four of «control de pista»): it comes in, its
 * temperature, it leaves loaded, and whatever else. Portal keeps one list of files, so the moment travels at the start
 * of the file's name («Ingreso-…»), which Portal keeps as it came; the thermometer has its own class. PURE.
 */
export type ShotMoment = 'arrival' | 'exit' | 'other';
export type UnitMoment = ShotMoment | 'temperature';
export const MOMENTS: readonly { key: UnitMoment; title: string; empty: string }[] = [
  { key: 'arrival', title: 'Ingreso', empty: 'Vacía' },
  { key: 'temperature', title: 'Temperatura', empty: 'Termómetro' },
  { key: 'exit', title: 'Salida', empty: 'Cargada' },
  { key: 'other', title: 'Galería', empty: 'Otras fotos' },
];
/** What can still be added to this file's moment from its viewer; the others are added from the gallery. */
export const shotMomentOf = (file: Pick<DispatchFile, 'name' | 'thermometer'>): ShotMoment | null => {
  const moment = momentOfFile(file);
  return moment === 'temperature' ? null : moment;
};
const PREFIX: Record<ShotMoment, string> = { arrival: 'Ingreso-', exit: 'Salida-', other: '' };
const CAMERA_NAME = /^(foto|video)-/;
/** Portal cuts long names from the front, where the moment goes. */
const NAME_MAX = 80;

export const momentOfFile = ({ name, thermometer }: Pick<DispatchFile, 'name' | 'thermometer'>): UnitMoment =>
  thermometer ? 'temperature' : name.startsWith(PREFIX.arrival) ? 'arrival' : name.startsWith(PREFIX.exit) ? 'exit' : 'other';
export const momentOfUpload = ({ thermometer, moment }: Pick<PendingUpload, 'thermometer' | 'moment'>): UnitMoment => (thermometer ? 'temperature' : moment ?? 'other');

/** The name a file goes up with. A picked one that happens to start like a moment stays among the others. */
export function nameInMoment(name: string, moment: ShotMoment = 'other'): string {
  if (moment === 'other') return momentOfFile({ name, thermometer: false }) === 'other' ? name : `Foto ${name}`;
  return `${PREFIX[moment]}${name.replace(CAMERA_NAME, '').slice(-(NAME_MAX - PREFIX[moment].length))}`;
}
/** Renamed by hand, it keeps its place. */
export function renamedInMoment(file: Pick<DispatchFile, 'name' | 'thermometer'>, typed: string): string {
  const moment = momentOfFile(file);
  return moment === 'temperature' || typed.startsWith(PREFIX[moment]) ? typed : `${PREFIX[moment]}${typed}`;
}

export type MomentSlot = { key: UnitMoment; title: string; empty: string; /** With its place in the unit's whole list, for the viewer. */ files: { file: DispatchFile; at: number }[]; uploads: PendingUpload[] };
export function slotsOf(files: readonly DispatchFile[], uploads: readonly PendingUpload[]): MomentSlot[] {
  const placed = files.map((file, at) => ({ file, at }));
  return MOMENTS.map((moment) => ({ ...moment, files: placed.filter(({ file }) => momentOfFile(file) === moment.key), uploads: uploads.filter((one) => momentOfUpload(one) === moment.key) }));
}

/** Said, never a stop (José 17/12): one photo is enough to leave. Null with nothing yet, when Portal's own line asks for the first. */
export function momentsLeftLine(dispatch: Pick<PlantDispatch, 'id' | 'files' | 'state' | 'missing'>, uploads: readonly PendingUpload[]): string | null {
  const slots = slotsOf(dispatch.files ?? [], uploads.filter((one) => one.dispatchId === dispatch.id));
  const empty = slots.filter((slot) => slot.key !== 'other' && !slot.files.length && !slot.uploads.length);
  if (!dispatch.files || empty.length === 0 || slots.every((slot) => !slot.files.length && !slot.uploads.length)) return null;
  const names = empty.map((slot) => slot.title.toLowerCase());
  const last = names.pop();
  return `Falta la foto de ${names.length ? `${names.join(', ')} y ${last}` : last}.${canFinish(dispatch) ? ' Puedes terminar igual.' : ''}`;
}

/** Where a company's trucks stand today: with one moving, the production began; only with none left can it end (José 17/12). */
export type PlantPace = { moving: boolean; allOut: boolean };
export function paceOf(queue: PlantQueue, companyId: string): PlantPace {
  const trips = queue.dispatches.filter((row) => row.company.id === companyId);
  return { moving: trips.some((row) => row.state !== 'pending'), allOut: trips.every((row) => row.state === 'dispatched') };
}
/** The companies with something to do about it now; a production on its way needs no row, the orders' progress already tells it (José 17/12). */
export const productionToDo = (queue: PlantQueue, today: boolean): { company: QueueCompany; pace: PlantPace }[] =>
  queue.companies.map((company) => ({ company, pace: paceOf(queue, company.id) })).filter(({ company, pace }) => {
    const { canStart, canEnd } = productionView(company, today, pace);
    return canStart || canEnd;
  });
