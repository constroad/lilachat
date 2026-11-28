import { projectToLine, STREET_REACH_M } from '@constroad/shared/obra';
import { FORMS_LEVEL } from './appForms.js';
import { metersLabel, workMapView, type WorkMap, type WorkMapLine, type WorkMapPoint, type WorkMapView, type WorkMapWork } from './workMap.js';
import { stationMarksOf, type StationMark } from './workMapStations.js';
import { stretchLineOf, stretchWorksOf } from './workMapProgress.js';
import type { DriveUploadResult } from './driveUpload.js';
import { pendingAlready, pendingEndOf } from './workByApprove.js';
import type { MapEditSend } from './workScopeDraft.js';
import { WALK_MAX_ACCURACY_M, type GpsFix } from './workStreetWalk.js';
import { sendMapTool, type WorkProgressDeps, type WorkProgressResult } from './workProgressSend.js';

/**
 * «Registrar avance» by hand (design o-06, Portal 57f06ec7): a stretch done without trucks
 * (subgrade, base, a prime coat from a tanker). It starts where that work stopped, the person
 * moves the end, adds photos already in the service's Drive, and it enters pending until the
 * resident approves it. Portal dates it by the phone's clock and refuses one ahead of now. PURE.
 */
export type ManualProgressDraft = { workId: string | null; fromM: number; toM: number; photoIds: string[]; note: string };
export type WorkManualProgressRequest = {
  kind: 'work_manual_progress';
  street_id: string;
  tag_id?: string;
  partida_id?: string;
  from_m: number;
  to_m: number;
  entry_id: string;
  device_at: string;
  photo_ids: string[];
  forms: number;
};

export const MANUAL_PHOTOS_MAX = 6;
export const MANUAL_NOTE_MAX = 280;
export const MANUAL_STEP_M = 10;
/** Portal refuses an end past the street's length plus half a meter. */
const END_TOLERANCE_M = 0.5;
const CENTIMETERS = 100;
/**
 * Metres to the centimetre. The street end goes as Portal stores `lengthM` (275.94, never 276):
 * Portal's `fitScopesToTrace` only follows a redrawn street with a stretch that ends exactly there.
 */
export const centimetersOf = (meters: number): number => Math.round(meters * CENTIMETERS) / CENTIMETERS;

export const MANUAL_PICK_WORK = 'Elige qué trabajo avanzó.';
export const MANUAL_NO_LENGTH = 'Indica hasta dónde avanzó.';
export const MANUAL_PAST_STREET = (lengthM: number) => `El avance pasa el largo de la calle (${Math.round(lengthM)} m).`;
export const MANUAL_SENT = 'Avance registrado.';
export const MANUAL_FAILED = 'No se pudo registrar el avance. Revisa tu señal y vuelve a enviar.';
export const MANUAL_PHOTO_UNLINKED = 'La foto subió al Drive, pero no se pudo adjuntar. Vuelve a intentarlo.';

const approvedEnd = (map: Pick<WorkMap, 'progress'>, streetId: string, workId: string): number | null => {
  const ends = map.progress.filter((one) => one.streetId === streetId && one.workId === workId && !one.rework).map((one) => one.toM);
  return ends.length ? Math.max(...ends) : null;
};

const scopeStart = (map: Pick<WorkMap, 'scopes'>, streetId: string, workId: string): number => {
  const starts = map.scopes.filter((scope) => scope.streetId === streetId && scope.workIds.includes(workId)).map((scope) => scope.fromM);
  return starts.length ? Math.min(...starts) : 0;
};

/**
 * «Sigue donde quedó»: the end of the approved progress of that work, or the start of its stretch;
 * past what still waits for approval (José 28/11), so the same stretch is not registered twice.
 */
export function manualStartOf(map: Pick<WorkMap, 'progress' | 'scopes' | 'pending'>, streetId: string, workId: string): number {
  const start = Math.round(approvedEnd(map, streetId, workId) ?? scopeStart(map, streetId, workId));
  return Math.max(start, pendingEndOf(map, streetId, workId) ?? start);
}

/** «Ya hay un avance registrado hasta…» when the end does not pass what waits; null otherwise. */
export function pendingProblem(map: Pick<WorkMap, 'pending'>, streetId: string, workId: string | null, toM: number): string | null {
  const pendingM = workId ? pendingEndOf(map, streetId, workId) : null;
  return pendingM !== null && toM <= pendingM ? pendingAlready(pendingM) : null;
}

/** The works the street's stretches carry; with one, it comes picked. */
export function manualDraftFor(map: WorkMap, streetId: string): { works: WorkMapWork[]; draft: ManualProgressDraft } {
  const works = stretchWorksOf(map, streetId);
  const only = works.length === 1 ? works[0]!.id : null;
  const fromM = only ? manualStartOf(map, streetId, only) : 0;
  return { works, draft: { workId: only, fromM, toM: fromM, photoIds: [], note: '' } };
}

/** Picking a work moves the start to where that work stopped; the end keeps the same length. */
export function pickManualWork(map: WorkMap, streetId: string, draft: ManualProgressDraft, workId: string): ManualProgressDraft {
  const fromM = manualStartOf(map, streetId, workId);
  return { ...draft, workId, fromM, toM: fromM + Math.max(0, draft.toM - draft.fromM) };
}

/** «−10 m» and «+10 m»: never before the start, never past the street. */
export const nudgeManualEnd = (draft: ManualProgressDraft, deltaM: number, lengthM: number): ManualProgressDraft =>
  ({ ...draft, toM: Math.min(lengthM, Math.max(draft.fromM, draft.toM + deltaM)) });

export function manualProblem(draft: ManualProgressDraft, lengthM: number): string | null {
  if (!draft.workId) return MANUAL_PICK_WORK;
  if (!(draft.toM > draft.fromM)) return MANUAL_NO_LENGTH;
  if (draft.toM > lengthM + END_TOLERANCE_M) return MANUAL_PAST_STREET(lengthM);
  return null;
}

/** «+120 m · 720 m²»; the area only when the street has its width. */
export function manualFigures(draft: ManualProgressDraft, widthM?: number): string {
  const lengthM = Math.max(0, draft.toM - draft.fromM);
  const length = `+${metersLabel(lengthM)}`;
  return widthM ? `${length} · ${metersLabel(lengthM * widthM).slice(0, -2)} m²` : length;
}

export const addManualPhoto = (draft: ManualProgressDraft, mediaId: string): ManualProgressDraft =>
  (draft.photoIds.includes(mediaId) || draft.photoIds.length >= MANUAL_PHOTOS_MAX ? draft : { ...draft, photoIds: [...draft.photoIds, mediaId] });

export function workManualProgressRequest(map: WorkMap, streetId: string, draft: ManualProgressDraft, entryId: string, now: Date): WorkManualProgressRequest {
  const partida = map.works.find((work) => work.id === draft.workId)?.partida;
  const workId = draft.workId ?? '';
  return {
    kind: 'work_manual_progress',
    street_id: streetId,
    ...(partida ? { partida_id: workId } : { tag_id: workId }),
    from_m: centimetersOf(draft.fromM),
    to_m: centimetersOf(draft.toM),
    entry_id: entryId,
    device_at: now.toISOString(),
    photo_ids: draft.photoIds.slice(0, MANUAL_PHOTOS_MAX),
    forms: FORMS_LEVEL,
  };
}

/** The same `entry_id` on a resend: Portal answers it was already marked. */
export const sendWorkManualProgress = (deps: WorkProgressDeps, note: string): Promise<WorkProgressResult> =>
  sendMapTool(deps, note.trim() ? { nota: note.trim().slice(0, MANUAL_NOTE_MAX) } : {}, { sent: MANUAL_SENT, failed: MANUAL_FAILED, own: true });

/** A photo for the progress: uploaded to the service's Drive first, its id rides with the progress. */
export type ManualPhotoUpload<F> = (file: F) => Promise<{ ok: true; mediaId: string } | { ok: false; message: string }>;

/** Portal answers the file's id; without it the photo cannot go as evidence. */
export const manualPhotoOf = (result: DriveUploadResult): Awaited<ReturnType<ManualPhotoUpload<unknown>>> => {
  if (!result.ok) return result;
  return result.mediaId ? { ok: true, mediaId: result.mediaId } : { ok: false, message: MANUAL_PHOTO_UNLINKED };
};

type ManualRun = { map: WorkMap; streetId: string; lengthM: number; draft: ManualProgressDraft; entryId: string; send: MapEditSend; now: Date };

/** Checks it, then sends it through the door; what is wrong comes back as the message to show. */
export async function runManualProgress(run: ManualRun): Promise<WorkProgressResult> {
  const problem = (run.draft.workId && pendingProblem(run.map, run.streetId, run.draft.workId, run.draft.toM)) || manualProblem(run.draft, run.lengthM);
  if (problem) return { ok: false, message: problem };
  return run.send(workManualProgressRequest(run.map, run.streetId, run.draft, run.entryId, run.now), (deps) => sendWorkManualProgress(deps, run.draft.note));
}

export const GPS_WEAK = (accuracyM: number) => `GPS débil (±${Math.round(accuracyM)} m): espera a cielo abierto o arrastra el círculo.`;
export const GPS_OFF_STREET = (distanceM: number) => `Estás a ${Math.round(distanceM)} m de la calle. Acércate o arrastra el círculo.`;
export const GPS_BEHIND = 'Tu posición queda antes del punto de partida.';
export const GPS_UNAVAILABLE = 'No se pudo leer tu ubicación. Revisa el permiso de ubicación o arrastra el círculo.';

/** «Mi GPS» (o-06): where the person stands, projected on the street, becomes the end. */
export function manualEndFromGps(draft: ManualProgressDraft, line: WorkMapPoint[], lengthM: number, fix: GpsFix): { draft: ManualProgressDraft } | { problem: string } {
  if (fix.accuracyM > WALK_MAX_ACCURACY_M) return { problem: GPS_WEAK(fix.accuracyM) };
  const projected = projectToLine(line, fix);
  if (!projected) return { problem: GPS_UNAVAILABLE };
  if (projected.distanceM > STREET_REACH_M) return { problem: GPS_OFF_STREET(projected.distanceM) };
  const toM = Math.min(lengthM, Math.round(projected.measureM));
  return toM > draft.fromM ? { draft: { ...draft, toM } } : { problem: GPS_BEHIND };
}

/** Where «Registrar avance» on the map leads (o-01): the one street with work, a choice, or nowhere yet. */
export type ProgressTarget = { kind: 'none' } | { kind: 'street'; streetId: string } | { kind: 'choose'; streets: Array<{ id: string; name: string }> };

export function progressTargetOf(map: Pick<WorkMap, 'streets' | 'scopes'>): ProgressTarget {
  const worked = new Set(map.scopes.filter((scope) => scope.workIds.length > 0).map((scope) => scope.streetId));
  const streets = map.streets.filter((street) => worked.has(street.id)).map(({ id, name }) => ({ id, name }));
  if (streets.length === 0) return { kind: 'none' };
  return streets.length === 1 ? { kind: 'street', streetId: streets[0]!.id } : { kind: 'choose', streets };
}

/** The map over «Registrar avance» (audit 08/11 item 6; design o-06): the street alone, what is done, and the new stretch. */
export function progressPreviewOf(map: WorkMap, streetId: string, draft: Pick<ManualProgressDraft, 'workId' | 'fromM' | 'toM'>): { view: WorkMapView; stretch: WorkMapLine[]; stations: StationMark[] } {
  const only: WorkMap = { ...map, streets: map.streets.filter((street) => street.id === streetId), scopes: map.scopes.filter((scope) => scope.streetId === streetId), progress: map.progress.filter((record) => record.streetId === streetId) };
  const color = map.works.find((work) => work.id === draft.workId)?.color;
  const line = draft.toM > draft.fromM ? stretchLineOf(map, streetId, draft.fromM, draft.toM) : null;
  return { view: workMapView(only), stretch: line ? [color ? { ...line, color } : line] : [], stations: stationMarksOf(only.streets) };
}

/** The four steps of «Registrar avance» (o-06), shown on top so the person knows where they are. */
export const MANUAL_STEPS = ['Trabajo', 'Hasta dónde', 'Foto', 'Enviar'] as const;

export function manualStepOf(draft: Pick<ManualProgressDraft, 'workId' | 'fromM' | 'toM' | 'photoIds'>): 1 | 2 | 3 | 4 {
  if (!draft.workId) return 1;
  if (draft.toM <= draft.fromM) return 2;
  return draft.photoIds.length ? 4 : 3;
}
