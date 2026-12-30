import { metersLabel, stationLabel, type WorkMap } from './workMap.js';
import { manualStartOf, type ManualProgressDraft } from './workManualProgress.js';
import { stretchWorksOf } from './workMapProgress.js';
import type { GpsStreet } from './workProgressRecord.js';

/**
 * «Registrar avance» in four steps (José 30/12: «no se entiende, no sabe la ingeniera qué hacer»; prototype
 * «Mapa: Avance y Campo»): 1 which work, 2 where (the GPS proposes the street), 3 how far it reached (the ring,
 * ±10 m, «Hasta donde estoy», «Hasta el final») with what it adds, 4 a photo and a note if she wants. ONE button
 * says what will be saved. PURE: the APK and the web draw what this decides.
 */
export const RECORD_STEP_TEXTS = {
  work: '¿Qué trabajo avanzó?',
  where: '¿Dónde?',
  reach: '¿Hasta dónde llegó hoy?',
  extras: 'Foto y nota',
  extrasHint: 'si quieres',
  waitWork: 'Elige el trabajo: así la app sabe dónde quedó.',
  change: 'Cambiar',
  less: '−10 m',
  more: '+10 m',
  toMe: 'Hasta donde estoy',
  toEnd: 'Hasta el final',
  noGain: 'Aún sin avance nuevo',
  howToMove: 'Arrastra el círculo o usa los botones.',
  pickWork: 'Elige el trabajo',
  moveFirst: 'Mueve el círculo hasta donde llegó',
  takePhoto: 'Tomar foto',
  photoHint: 'Con sello de fecha y lugar',
  photoTaken: 'Foto tomada',
  photoRemove: 'Toca para quitarla',
  doneTitle: 'Avance registrado',
  doneHint: 'Ya cuenta en el avance. Si te equivocaste, deshazlo.',
  undo: 'Deshacer',
  undone: 'Avance deshecho.',
  ok: 'Listo',
} as const;

/** One tap of «−10 m» or «+10 m». */
export const RECORD_NUDGE_M = 10;
const FULL_PCT = 100;
const percentOf = (meters: number, lengthM: number) => (lengthM > 0 ? Math.max(0, Math.min(FULL_PCT, Math.round((meters / lengthM) * FULL_PCT))) : 0);
const areaOf = (gainM: number, widthM: number | undefined) => (widthM ? ` · ≈ ${metersLabel(Math.round(gainM * widthM)).slice(0, -2)} m²` : '');

export type RecordWorkRow = { id: string; name: string; color: string; doneText: string };

/** Step 1: the works the street carries, each with how much of the street it has done. */
export function recordWorkRows(map: WorkMap, streetId: string): RecordWorkRow[] {
  const street = map.streets.find((one) => one.id === streetId);
  const lengthM = street?.lengthM ?? 0;
  return stretchWorksOf(map, streetId).map((work) => ({ id: work.id, name: work.name, color: work.color, doneText: `${street?.name ?? ''}: ${percentOf(manualStartOf(map, streetId, work.id), lengthM)} % hecho` }));
}

/** Step 2: the GPS picked the street, or where it runs. */
export const recordWhere = (located: Pick<GpsStreet, 'name' | 'accuracyM'> | null, lengthM: number): string =>
  located ? `Por tu GPS: estás en esta calle · ±${Math.round(located.accuracyM)} m` : `${stationLabel(0)} → ${stationLabel(lengthM)}`;

export type RecordReach = { reach: string; from: string; gain: string; change: string; /** The work already reached the end of the street. */ done: boolean };

/** Step 3: where the ring is, where the work was, what it adds and how the street changes. */
export function recordReach(draft: Pick<ManualProgressDraft, 'fromM' | 'toM'>, lengthM: number, widthM: number | undefined, streetName: string): RecordReach {
  const gainM = Math.max(0, draft.toM - draft.fromM);
  const moved = gainM >= 1;
  return {
    reach: stationLabel(Math.max(draft.fromM, draft.toM)),
    from: `Quedó en ${stationLabel(draft.fromM)}`,
    gain: moved ? `+${metersLabel(Math.round(gainM))}${areaOf(gainM, widthM)}` : RECORD_STEP_TEXTS.noGain,
    change: moved ? `${streetName} pasa de ${percentOf(draft.fromM, lengthM)} % a ${percentOf(draft.toM, lengthM)} %` : RECORD_STEP_TEXTS.howToMove,
    done: lengthM > 0 && draft.fromM >= lengthM,
  };
}

/** The one button: what will be saved, or what is missing first. */
export function recordCta(workName: string | null, draft: Pick<ManualProgressDraft, 'workId' | 'fromM' | 'toM'>): { label: string; ready: boolean } {
  if (!workName || !draft.workId) return { label: RECORD_STEP_TEXTS.pickWork, ready: false };
  const gainM = Math.round(Math.max(0, draft.toM - draft.fromM));
  return gainM >= 1 ? { label: `Registrar +${metersLabel(gainM)} de ${workName}`, ready: true } : { label: RECORD_STEP_TEXTS.moveFirst, ready: false };
}

/** The end: what was saved, in one line under the work's name. */
export function recordDoneText(streetName: string, draft: Pick<ManualProgressDraft, 'fromM' | 'toM'>, widthM: number | undefined): string {
  const gainM = Math.max(0, draft.toM - draft.fromM);
  return `${streetName} · ${stationLabel(draft.fromM)} → ${stationLabel(draft.toM)} · +${metersLabel(Math.round(gainM))}${areaOf(gainM, widthM)}`;
}
