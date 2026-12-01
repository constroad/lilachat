import { lengthOfLine, pickStreet, pointAtMeasure, projectToLine, streetAtTap, TAP_TOLERANCE_TOUCH_PX, type TapFeatures } from '@constroad/shared/obra';
import { metersPerPixel } from './workLineWidth.js';
import { metersLabel, type WorkMapLine, type WorkMapPoint, type WorkMapStreet } from './workMap.js';
import type { StationMark } from './workMapStations.js';
import type { WorkProgressResult } from './workProgressSend.js';
import { STREET_FAILED, streetDraftProblem, WORK_MAP_DRAFT_COLOR, workStreetRequest, type StreetDraft, type WorkStreetRequest } from './workStreetDraft.js';
import { unfoldLine } from './lineUnfold.js';

export { unfoldLine };

/**
 * ma02 «Marcar calles del área» (José approved Portal's prototype 28/11): every road of the base map
 * the engineer taps comes whole and named into one numbered list; «Listo» saves them one by one
 * through the same `guardar_calle_de_obra` as the single-street editor. PURE: APK and web draw here.
 */
/** `key` is also the street's `entry_id`: a resend after a lost answer never saves it twice. */
export type BatchStreet = { key: string; name: string; mapName: string; points: WorkMapPoint[]; widthM: number | null; stageId?: string; source: 'map' | 'hand'; error?: string };
export type StreetBatch = { streets: BatchStreet[] };
export type BatchTap = { kind: 'changed'; batch: StreetBatch } | { kind: 'confirm'; key: string; question: string } | { kind: 'problem'; message: string };
export type BatchSaved = { ok: boolean; batch: StreetBatch; savedCount: number; message: string };

export const EMPTY_BATCH: StreetBatch = { streets: [] };
export const BATCH_NO_STREET = 'Ahí no hay una calle del mapa. Toca sobre la vía, o usa «Trazar a mano».';
export const BATCH_EMPTY = 'Toca en el mapa al menos una calle.';
/** The foot of the list before the first street: a hint, never a greyed-out button (field rule). */
export const BATCH_START_HINT = 'Toca una calle para empezar';
const NO_NAME = 'Sin nombre';

/** Two lines are the same street when three points along one lie this close to the other (half a lane plus GPS). */
export const SAME_STREET_M = 15;
/** Where the overlap rule looks along a line: a crossing touches at most one of them. */
const SAMPLE_SHARES = [0.25, 0.5, 0.75];

const allNear = (line: WorkMapPoint[], other: WorkMapPoint[]): boolean => {
  const lengthM = lengthOfLine(line);
  return SAMPLE_SHARES.every((share) => {
    const point = pointAtMeasure(line, lengthM * share);
    const foot = point ? projectToLine(other, point) : null;
    return Boolean(foot && foot.distanceM <= SAME_STREET_M);
  });
};

/** The rule against twins: one line lies along the other (a stretch of a road is that road). */
export function sameStreetLine(one: WorkMapPoint[], other: WorkMapPoint[]): boolean {
  if (one.length < 2 || other.length < 2) return false;
  return allNear(one, other) || allNear(other, one);
}

const lengthOf = (street: Pick<BatchStreet, 'points'>): number => (street.points.length < 2 ? 0 : Math.round(lengthOfLine(street.points)));
const edited = (street: BatchStreet): boolean => street.source === 'hand' || street.name !== street.mapName || street.widthM !== null;
const shownName = (name: string): string => name.trim() || NO_NAME;

export const removeBatchStreet = (batch: StreetBatch, key: string): StreetBatch => ({ streets: batch.streets.filter((street) => street.key !== key) });

/** A tap on a street of the list takes it out; with edits it asks first. */
function toggleOff(batch: StreetBatch, street: BatchStreet): BatchTap {
  if (!edited(street)) return { kind: 'changed', batch: removeBatchStreet(batch, street.key) };
  return { kind: 'confirm', key: street.key, question: `«${shownName(street.name)}» tiene cambios. ¿Quitarla de la lista?` };
}

/** A hand street has no road under it: a tap close to its line is a tap on it. */
const handStreetAt = (batch: StreetBatch, tap: WorkMapPoint): BatchStreet | undefined =>
  batch.streets.find((street) => street.source === 'hand' && (projectToLine(street.points, tap)?.distanceM ?? Infinity) <= SAME_STREET_M);

const inAreaMessage = (street: WorkMapStreet): string => `«${shownName(street.name)}» ya está en el área.`;

/** The saved street a tap lands on: the picked road lies along it, or the finger is on its line with no road picked. */
function areaStreetAt(saved: readonly WorkMapStreet[], tap: WorkMapPoint, axis: WorkMapPoint[] | null): WorkMapStreet | undefined {
  if (axis) return saved.find((street) => sameStreetLine(street.line, axis));
  return saved.find((street) => street.line.length >= 2 && (projectToLine(street.line, tap)?.distanceM ?? Infinity) <= SAME_STREET_M);
}

/** The finger's reach in metres at `zoom` (16 px); without a zoom only the road under the finger decides. */
export const batchTapToleranceM = (zoom: number | undefined, latitude: number): number =>
  zoom === undefined || !Number.isFinite(zoom) ? 0 : TAP_TOLERANCE_TOUCH_PX * metersPerPixel(zoom, latitude);

/** The closest of `items` whose line passes within `toleranceM` of the tap. */
function closestWithin<T>(items: readonly T[], lineOf: (item: T) => WorkMapPoint[], tap: WorkMapPoint, toleranceM: number): T | undefined {
  if (toleranceM <= 0) return undefined;
  let best: { item: T; distanceM: number } | undefined;
  for (const item of items) {
    const line = lineOf(item);
    const distanceM = line.length >= 2 ? projectToLine(line, tap)?.distanceM ?? Infinity : Infinity;
    if (distanceM <= toleranceM && (!best || distanceM < best.distanceM)) best = { item, distanceM };
  }
  return best?.item;
}

/**
 * One tap on the map: a new road joins the list, a listed one leaves it, one already in the area is refused.
 * Our streets win within the finger's reach (APK 01/12: zoomed out, a tap on «Av. El Sol» picked the base
 * map road crossing it); `toleranceM` is `batchTapToleranceM` of the map's zoom.
 */
export function tapStreetBatch(batch: StreetBatch, at: TapFeatures, saved: readonly WorkMapStreet[], newKey: string, toleranceM = 0): BatchTap {
  const listedNear = closestWithin(batch.streets, (street) => street.points, at.tap, toleranceM);
  if (listedNear) return toggleOff(batch, listedNear);
  const savedNear = closestWithin(saved, (street) => street.line, at.tap, toleranceM);
  if (savedNear) return { kind: 'problem', message: inAreaMessage(savedNear) };
  const road = streetAtTap(at);
  const pick = road ? pickStreet(road) : null;
  const axis = pick ? unfoldLine(pick.axis.map(({ lat, lng }) => ({ lat, lng }))) : null;
  const inArea = areaStreetAt(saved, at.tap, axis);
  if (!pick || !axis) {
    const hand = handStreetAt(batch, at.tap);
    if (hand) return toggleOff(batch, hand);
    return { kind: 'problem', message: inArea ? inAreaMessage(inArea) : BATCH_NO_STREET };
  }
  const listed = batch.streets.find((street) => sameStreetLine(street.points, axis));
  if (listed) return toggleOff(batch, listed);
  if (inArea) return { kind: 'problem', message: inAreaMessage(inArea) };
  const street: BatchStreet = { key: newKey, name: pick.name, mapName: pick.name, points: axis, widthM: null, source: 'map' };
  return { kind: 'changed', batch: { streets: [...batch.streets, street] } };
}

/** «Trazar a mano» comes back from the single-street editor as one more item. */
export function addHandStreet(batch: StreetBatch, draft: StreetDraft, key: string): StreetBatch {
  const street: BatchStreet = { key, name: draft.name, mapName: '', points: draft.points.map(({ lat, lng }) => ({ lat, lng })), widthM: draft.widthM, source: 'hand', ...(draft.stageId ? { stageId: draft.stageId } : {}) };
  return { streets: [...batch.streets, street] };
}

/** Rename or set a width; the item's last error goes with the edit. */
export function editBatchStreet(batch: StreetBatch, key: string, change: Partial<Pick<BatchStreet, 'name' | 'widthM'>>): StreetBatch {
  if (!batch.streets.some((street) => street.key === key)) return batch;
  return { streets: batch.streets.map((street) => (street.key === key ? { ...withoutError(street), ...change } : street)) };
}

const withoutError = (street: BatchStreet): BatchStreet => {
  const { error: _dropped, ...rest } = street;
  return rest;
};

export const batchCountLabel = (count: number): string => (count === 1 ? '1 calle' : `${count} calles`);
export const batchDoneLabel = (count: number): string => `Listo · ${batchCountLabel(count)}`;
/** `index` counts from zero: the street being sent now. */
export const batchSaveLabel = (index: number, total: number): string => `Guardando ${index + 1} de ${total}…`;
export const batchStreetLengthM = lengthOf;

/** «3 calles · 917 m» under «Área de trabajo». */
export function batchTotals(batch: StreetBatch): { count: number; lengthM: number; label: string } {
  const lengthM = batch.streets.reduce((sum, street) => sum + lengthOf(street), 0);
  return { count: batch.streets.length, lengthM, label: `${batchCountLabel(batch.streets.length)} · ${metersLabel(lengthM)}` };
}

/** What the single-street engine checks and sends for one item. */
export const batchStreetDraft = (street: BatchStreet): StreetDraft => ({ name: street.name, points: street.points, widthM: street.widthM, mode: street.source === 'hand' ? 'hand' : 'street', pick: null, ...(street.stageId ? { stageId: street.stageId } : {}) });

/** What stops «Listo», with the number of the street on the map. */
export function batchProblem(batch: StreetBatch): string | null {
  if (!batch.streets.length) return BATCH_EMPTY;
  for (const [index, street] of batch.streets.entries()) {
    const problem = streetDraftProblem(batchStreetDraft(street));
    if (problem) return `Calle ${index + 1}: ${problem}`;
  }
  return null;
}

export const batchRequests = (batch: StreetBatch): WorkStreetRequest[] => batch.streets.map((street) => workStreetRequest(batchStreetDraft(street), street.key));

/** The number of each street at its START, the same as its row in the list (design ma02). */
export function batchNumbers(batch: StreetBatch): StationMark[] {
  return batch.streets.flatMap((street, index) => {
    const start = street.points[0];
    return start ? [{ streetId: `lote-${street.key}`, label: String(index + 1), lat: start.lat, lng: start.lng }] : [];
  });
}

/** The streets of the list, each with its name and measured length written inside the line. */
export const batchLines = (batch: StreetBatch): WorkMapLine[] =>
  batch.streets.filter((street) => street.points.length >= 2).map((street) => ({ streetId: `lote-${street.key}`, color: WORK_MAP_DRAFT_COLOR, coordinates: street.points.map((point) => [point.lng, point.lat] as [number, number]), label: { name: street.name, lengthM: lengthOf(street) } }));

type StreetSave = (draft: StreetDraft, entryId: string) => Promise<WorkProgressResult>;

const sendOne = async (save: StreetSave, street: BatchStreet): Promise<WorkProgressResult> => {
  try {
    return await save(batchStreetDraft(street), street.key);
  } catch {
    // A dropped socket or a thrown door: the street stays in the list with the plain retry message.
    return { ok: false, message: STREET_FAILED };
  }
};

const doneMessage = (count: number): string => (count === 1 ? '1 calle guardada. Ya aparece en el mapa.' : `${count} calles guardadas. Ya aparecen en el mapa.`);

/** «Se guardó 1 de 5. »: nothing when the first one failed. */
const savedSoFar = (count: number, total: number): string => (count === 0 ? '' : `${count === 1 ? 'Se guardó 1' : `Se guardaron ${count}`} de ${total}. `);

/** One by one, in the list's order; the first failure stops it and the unsaved stay with Portal's message. */
export async function saveStreetBatch(batch: StreetBatch, save: StreetSave, onProgress: (index: number, total: number) => void): Promise<BatchSaved> {
  const total = batch.streets.length;
  for (const [index, street] of batch.streets.entries()) {
    onProgress(index, total);
    const sent = await sendOne(save, street);
    if (!sent.ok) {
      const left = batch.streets.slice(index).map((one) => (one.key === street.key ? { ...one, error: sent.message } : one));
      return { ok: false, batch: { streets: left }, savedCount: index, message: `${savedSoFar(index, total)}${shownName(street.name)}: ${sent.message}` };
    }
  }
  return { ok: true, batch: EMPTY_BATCH, savedCount: total, message: doneMessage(total) };
}

/** Marks the lines of the streets already in the area (José 01/12): never counted, never listed. */
export const AREA_STREET_TONE = 'area';
/** Light map: a pale slate line, its name in a darker grey; dark map: a little lighter than the roads, its name in light grey. */
const AREA_COLORS = { light: { line: 'hsl(215, 16%, 80%)', name: 'hsl(215, 14%, 38%)' }, dark: { line: 'hsl(216, 20%, 48%)', name: 'hsl(214, 18%, 80%)' } } as const;

/** The streets already in the area while marking: thinner than a selected one, muted, their name in grey along the line. */
export function batchAreaLines(saved: readonly WorkMapStreet[], dark: boolean): WorkMapLine[] {
  const colors = dark ? AREA_COLORS.dark : AREA_COLORS.light;
  return saved.filter((street) => street.line.length >= 2).map((street) => ({ streetId: street.id, color: colors.line, tone: AREA_STREET_TONE, labelColor: colors.name, coordinates: street.line.map((point) => [point.lng, point.lat] as [number, number]), label: { name: street.name, lengthM: street.lengthM } }));
}
