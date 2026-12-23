import { FORMS_LEVEL } from './appForms.js';
import { limaDayKey } from './birthdays.js';
import { sendMapTool, type WorkProgressDeps, type WorkProgressResult } from './workProgressSend.js';

/**
 * The stages of a work from the field (José 23/12/2026, Aucallama; Portal's «Etapas de la obra»): a member
 * picks a stage, fixes where it STARTS with the phone's GPS, walks, fixes where it ENDS, and Portal draws the
 * road between both as the stage's street. Then marks how much of each partida of m² is done along it, a
 * quarter at a time. Portal has three tools for it: one reads the list, one fixes an end, one marks a share.
 * Both writes are idempotent at Portal (an end sent again lands the same, a share marked again replaces the
 * old one), and a stage born without signal is found again by its name. PURE: the APK and the web use it.
 */
export type StageFix = { lat: number; lng: number; /** The GPS spread in meters; null when the phone did not say. */ accuracyM: number | null };
export type StagePartidaShare = { partidaId: string; name: string; pct: number; /** Waiting on the phone to be sent. */ pending?: true };
export type SiteStage = {
  /** null: born on the phone, not in Portal yet. */
  id: string | null;
  name: string;
  /** Portal drew the road between both ends. */
  drawn: boolean;
  lengthM: number | null;
  widthM: number | null;
  start: StageFix | null;
  end: StageFix | null;
  partidas: StagePartidaShare[];
  pending?: true;
};
export type SiteStageList = { stages: SiteStage[] };
export type SiteStageStep = 'start' | 'end' | 'waiting' | 'progress';
export type StageEnd = 'start' | 'end';

type WirePoint = { lat: number; lng: number; precision_m?: number };
export type WorkStagesRequest = { kind: 'work_stages'; forms: number };
export type WorkStageEndsRequest = { kind: 'work_stage_ends'; stage_id?: string; name: string; start?: WirePoint; end?: WirePoint; entry_id: string; forms: number };
export type WorkStageProgressRequest = { kind: 'work_stage_progress'; stage_id: string; partida_id: string; pct: number; date: string; entry_id: string; forms: number };
export type WorkStageWrite = WorkStageEndsRequest | WorkStageProgressRequest;

/** Portal refuses a GPS spread over 500 m (`MAX_GPS_SPREAD_M`). */
const FIX_SPREAD_MAX_M = 500;
const PERCENT = 100;
const NAME_MAX = 60;
const STAGE_NAME = /^etapa\s+(\d+)$/i;

export const STAGE_AMOUNTS: ReadonlyArray<{ pct: number; label: string }> = [
  { pct: 25, label: '25 %' },
  { pct: 50, label: '50 %' },
  { pct: 75, label: '75 %' },
  { pct: 100, label: 'Toda la etapa' },
];

export const STAGE_TEXTS = {
  /** The button inside the map's «Etapas» (José 23/12: no tab of its own). */
  openFromMap: 'Fijar inicio y fin con GPS',
  backToMap: 'Volver a las etapas',
  empty: 'La obra no tiene etapas. Crea la primera y fija su inicio donde estás.',
  newStage: 'Nueva etapa',
  fixStart: 'Fijar el inicio aquí',
  fixEnd: 'Fijar el fin aquí',
  markProgress: 'Marcar avance de la etapa',
  moveStart: 'Mover el inicio aquí',
  moveEnd: 'Mover el fin aquí',
  more: 'Más',
  back: 'Etapas',
  startHint: 'Párate donde empieza la etapa y toca el botón.',
  endHint: 'Camina hasta donde termina la etapa y toca el botón.',
  waitingHint: 'El inicio y el fin están guardados. La etapa se traza sola apenas haya señal.',
  progressTitle: 'Marcar avance',
  partida: 'Partida',
  amount: '¿Cuánto de la etapa?',
  save: 'Guardar avance',
  noPartidas: 'El servicio no tiene partidas de m² para marcar.',
  startFixed: 'Inicio fijado. Camina al final de la etapa.',
  endFixed: 'Fin fijado. Portal traza la etapa por la vía.',
  progressSaved: 'Avance guardado: el cliente ya lo ve.',
  queued: 'Guardado en el teléfono. Sale solo apenas haya señal.',
  loadFailed: 'No se pudieron cargar las etapas.',
  savedCopy: 'No se pudieron cargar las etapas: se ve lo guardado en el teléfono.',
  retry: 'Reintentar',
  sendFailed: 'No se pudo guardar. Revisa tu señal y vuelve a intentarlo.',
} as const;

type Raw = Record<string, unknown>;
const objectOf = (raw: unknown): Raw => (raw && typeof raw === 'object' ? (raw as Raw) : {});
const textOf = (raw: unknown): string => (typeof raw === 'string' ? raw.trim() : '');
const numberOf = (raw: unknown): number | null => (typeof raw === 'number' && Number.isFinite(raw) ? raw : null);
const rowsOf = (raw: unknown): Raw[] => (Array.isArray(raw) ? raw.filter((one): one is Raw => Boolean(one) && typeof one === 'object') : []);

function fixOf(raw: unknown): StageFix | null {
  const point = objectOf(raw);
  const [lat, lng] = [numberOf(point.lat), numberOf(point.lng)];
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const accuracy = numberOf(point.accuracyM) ?? numberOf(point.precisionM);
  return { lat, lng, accuracyM: accuracy !== null && accuracy >= 0 ? accuracy : null };
}

const shareOf = (raw: Raw): StagePartidaShare | null => {
  const partidaId = textOf(raw.partidaId);
  return partidaId ? { partidaId, name: textOf(raw.nombre) || 'Partida', pct: Math.max(0, Math.min(PERCENT, numberOf(raw.porcentaje) ?? 0)) } : null;
};

function stageOf(raw: Raw, drawn: boolean): SiteStage | null {
  const id = textOf(raw.etapaId);
  const name = textOf(raw.nombre);
  if (!id || !name) return null;
  return {
    id, name, drawn,
    lengthM: drawn ? numberOf(raw.largoM) : null,
    widthM: numberOf(raw.anchoM),
    start: fixOf(raw.inicio),
    end: fixOf(raw.fin),
    partidas: rowsOf(raw.partidas).flatMap((one) => shareOf(one) ?? []),
  };
}

/** Portal's `{ etapas, sinTrazar }`, as is or wrapped once more by the door (`data.data`): drawn first, in Portal's order. */
export function workStagesOf(data: unknown): SiteStageList {
  const outer = objectOf(data);
  const raw = 'etapas' in outer || 'sinTrazar' in outer ? outer : objectOf(outer.data);
  const drawn = rowsOf(raw.etapas).flatMap((one) => stageOf(one, true) ?? []);
  const waiting = rowsOf(raw.sinTrazar).flatMap((one) => stageOf(one, false) ?? []);
  return { stages: [...drawn, ...waiting] };
}

/** The one thing the field does next on this stage. */
export function stageStepOf(stage: SiteStage): SiteStageStep {
  if (stage.drawn && stage.id) return 'progress';
  if (!stage.start) return 'start';
  return stage.end ? 'waiting' : 'end';
}

/** «Etapa N» after the highest one numbered so: nothing is typed in the field. */
export function nextStageName(stages: readonly Pick<SiteStage, 'name'>[]): string {
  const numbers = stages.map((stage) => Number(STAGE_NAME.exec(stage.name.trim())?.[1] ?? 0));
  return `Etapa ${Math.max(stages.length, ...numbers) + 1}`;
}

/** A new stage, only on the screen until its start is fixed. */
export const draftStage = (name: string): SiteStage => ({ id: null, name: name.slice(0, NAME_MAX), drawn: false, lengthM: null, widthM: null, start: null, end: null, partidas: [] });

/** «Tu ubicación ±6 m»: the margin is always on screen before a tap. */
export function fixLineOf(fix: StageFix | null): string {
  if (!fix) return 'Buscando tu ubicación…';
  return fix.accuracyM === null ? 'Tu ubicación' : `Tu ubicación ±${Math.round(fix.accuracyM)} m`;
}

/** Why the end cannot be fixed with this reading; null when it can. */
export function fixProblemOf(fix: StageFix | null): string | null {
  if (!fix) return 'Espera a que el teléfono encuentre tu ubicación.';
  if (fix.accuracyM !== null && fix.accuracyM > FIX_SPREAD_MAX_M) return `La señal del GPS es muy débil (±${Math.round(fix.accuracyM)} m). Sal a cielo abierto y espera unos segundos.`;
  return null;
}

/** Why the progress cannot be marked yet; null when it can. Without a width Portal has no m² and refuses the share. */
export function progressProblemOf(stage: SiteStage): string | null {
  if (stage.widthM === null) return 'Falta el ancho de la vía de la etapa: la oficina lo pone en Portal.';
  return stage.partidas.length ? null : STAGE_TEXTS.noPartidas;
}

export const workStagesRequest = (): WorkStagesRequest => ({ kind: 'work_stages', forms: FORMS_LEVEL });

const wirePointOf = (fix: StageFix): WirePoint => ({ lat: fix.lat, lng: fix.lng, ...(fix.accuracyM !== null ? { precision_m: Math.round(fix.accuracyM) } : {}) });

/** One end at a time; the name always rides, so a stage born without signal is found again on a resend. */
export const stageEndsRequest = (stage: Pick<SiteStage, 'id' | 'name'>, which: StageEnd, fix: StageFix, entryId: string): WorkStageEndsRequest => ({
  kind: 'work_stage_ends',
  ...(stage.id ? { stage_id: stage.id } : {}),
  name: stage.name,
  [which]: wirePointOf(fix),
  entry_id: entryId,
  forms: FORMS_LEVEL,
});

/** The share of the stage done from its start, dated the Lima day of the tap (not the day it reaches Portal). */
export const stageProgressRequest = (stage: Pick<SiteStage, 'id'>, partidaId: string, pct: number, at: Date, entryId: string): WorkStageProgressRequest => ({
  kind: 'work_stage_progress',
  stage_id: stage.id ?? '',
  partida_id: partidaId,
  pct,
  date: limaDayKey(at),
  entry_id: entryId,
  forms: FORMS_LEVEL,
});

const fixFromWire = (point: WirePoint): StageFix => ({ lat: point.lat, lng: point.lng, accuracyM: point.precision_m ?? null });
const sameStage = (stage: SiteStage, write: { stage_id?: string; name?: string }) =>
  write.stage_id ? stage.id === write.stage_id : stage.name.trim().toLowerCase() === (write.name ?? '').trim().toLowerCase();

function withEnds(stages: SiteStage[], write: WorkStageEndsRequest): SiteStage[] {
  const ends = { ...(write.start ? { start: fixFromWire(write.start) } : {}), ...(write.end ? { end: fixFromWire(write.end) } : {}) };
  if (!stages.some((stage) => sameStage(stage, write))) return [...stages, { ...draftStage(write.name), ...ends, pending: true }];
  // A moved end redraws the road: until Portal answers, the stage reads as waiting.
  return stages.map((stage) => (sameStage(stage, write) ? { ...stage, ...ends, drawn: false, pending: true } : stage));
}

function withShare(stages: SiteStage[], write: WorkStageProgressRequest): SiteStage[] {
  return stages.map((stage) => {
    if (!sameStage(stage, write)) return stage;
    const partidas = stage.partidas.map((share): StagePartidaShare => (share.partidaId === write.partida_id ? { ...share, pct: write.pct, pending: true } : share));
    return { ...stage, partidas };
  });
}

/** The list as it will be once the writes waiting on the phone land, in the order they were made. */
export function withQueuedStageWrites(list: SiteStageList, writes: readonly WorkStageWrite[]): SiteStageList {
  const stages = writes.reduce((all, write) => (write.kind === 'work_stage_ends' ? withEnds(all, write) : withShare(all, write)), list.stages);
  return { stages };
}

const isStageWrite = (raw: unknown): raw is WorkStageWrite => {
  const kind = objectOf(raw).kind;
  return kind === 'work_stage_ends' || kind === 'work_stage_progress';
};

/**
 * Ends Portal already kept that its list does not carry yet (an undrawn stage lists only its name until Portal's
 * next release): only a missing end of a stage still waiting is filled, and Portal's own answer always wins.
 */
export function withLandedEnds(list: SiteStageList, writes: readonly WorkStageWrite[]): SiteStageList {
  const ends = writes.filter((write): write is WorkStageEndsRequest => write.kind === 'work_stage_ends');
  const landed = (stage: SiteStage, which: StageEnd): StageFix | null => {
    const point = ends.filter((write) => sameStage(stage, write) && write[which]).at(-1)?.[which];
    return point ? fixFromWire(point) : null;
  };
  const stages = list.stages.map((stage) => (stage.drawn ? stage : { ...stage, start: stage.start ?? landed(stage, 'start'), end: stage.end ?? landed(stage, 'end') }));
  return { stages };
}

/** The stage writes among a queue's payloads (`{ request }`), for `withQueuedStageWrites`. */
export const stageWritesOf = (payloads: readonly unknown[]): WorkStageWrite[] => payloads.flatMap((payload) => {
  const request = objectOf(payload).request;
  return isStageWrite(request) ? [request] : [];
});

/** «812 m · Imprimación 50 % · Carpeta 0 %», or what is still missing. */
export function stageLineOf(stage: SiteStage): string {
  const step = stageStepOf(stage);
  if (step === 'start') return 'Sin inicio ni fin';
  if (step === 'end') return 'Inicio fijado · falta el fin';
  if (step === 'waiting') return 'Inicio y fin fijados · se traza con señal';
  const length = stage.lengthM !== null ? [`${Math.round(stage.lengthM)} m`] : [];
  return [...length, ...stage.partidas.map((share) => `${share.name} ${Math.round(share.pct)} %`)].join(' · ');
}

/** Every partida of m² the drawn stages carry (Portal lists them all on each stage), once. */
export function stagePartidasOf(stages: readonly SiteStage[]): Array<{ partidaId: string; name: string }> {
  const seen = new Map<string, string>();
  for (const share of stages.flatMap((stage) => stage.partidas)) if (!seen.has(share.partidaId)) seen.set(share.partidaId, share.name);
  return [...seen].map(([partidaId, name]) => ({ partidaId, name }));
}

/** The label the field queue lists while it waits. */
export const stageWriteLabel = (write: WorkStageWrite, stageName: string): string =>
  write.kind === 'work_stage_progress' ? `Avance · ${stageName}` : `${write.start ? 'Inicio' : 'Fin'} · ${stageName}`;

export const sendStageList = (deps: WorkProgressDeps): Promise<WorkProgressResult> => sendMapTool(deps, {}, { sent: '', failed: STAGE_TEXTS.loadFailed });
export const sendStageWrite = (deps: WorkProgressDeps): Promise<WorkProgressResult> => sendMapTool(deps, {}, { sent: '', failed: STAGE_TEXTS.sendFailed });

/** What a write confirms on screen, in our words (Portal's text is for the chat). */
export const stageWriteDone = (write: WorkStageWrite): string =>
  write.kind === 'work_stage_progress' ? STAGE_TEXTS.progressSaved : write.start ? STAGE_TEXTS.startFixed : STAGE_TEXTS.endFixed;
