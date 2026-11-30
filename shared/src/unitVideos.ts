import { FORMS_LEVEL } from './appForms.js';
import type { FormSubmitReply } from './appActions.js';
import type { CommandNotice, CommandOutcome } from './botCommands.js';
import type { DriveUploadResult } from './driveUpload.js';
import type { FieldDocument, FormSection, RepeatItem } from './fieldDocument.js';
import { newFieldJob, type FieldJob, type FieldJobFile, type FieldJobVerdict } from './fieldQueue.js';
import type { ViewableFile } from './fileViewer.js';
import { judgeNotice, judgeReply, type SaveVerdict } from './reportSaves.js';

/**
 * The optional videos of a control de pista unit (José 30/11, Portal 44525ae4: videos go too,
 * optional, chosen by the engineer). The video goes up to the service's Drive
 * by `subir_al_drive` (the house path, with the camera's stamp), then `agregar_video_adicional`
 * ties it to the unit. They live in their own section, never in the PDF; the engineer checks
 * which ones go to the client's group with the album. PURE: the APK and the web draw from here.
 */
export const UNIT_VIDEOS_FORM = 'videos';
export const UNIT_VIDEO_TOOL = 'agregar_video_adicional';
/** Portal's `MAX_UNIT_VIDEOS`. */
export const UNIT_VIDEOS_MAX = 5;
/** What the camera records at most: `subir_al_drive` takes videos up to 60 s. */
export const UNIT_VIDEO_SECONDS = 60;
export const UNIT_VIDEO_MIME = 'video/mp4';
export const ADD_UNIT_VIDEO = 'Agregar video';
export const RECORD_UNIT_VIDEO = 'Grabar';
export const PICK_UNIT_VIDEO = 'Galería';
export const REMOVE_UNIT_VIDEO = 'Quitar';
export const REMOVE_VIDEO_QUESTION = '¿Quitar este video de la unidad?';
export const UNIT_VIDEO_CAMERA_TITLE = 'Video de la unidad';
export const UNIT_VIDEO_FAILED = 'No se pudo agregar el video; inténtalo de nuevo.';
export const UNIT_VIDEO_UPLOADING = 'Subiendo video…';
export const UNIT_VIDEO_ADDED = 'Video agregado a la unidad.';
export const UNIT_VIDEO_QUEUED = 'Video guardado en el teléfono. Se sube solo, apenas haya señal.';
export const UNIT_VIDEO_JOB_LABEL = 'Video de la unidad';
const FILE_GONE = 'El video ya no está en el teléfono.';

export type UnitVideo = { id: string; url: string; thumbUrl: string; date: string; hour: string; caption: string };
export type UnitVideos = { section: FormSection; videos: UnitVideo[]; full: boolean };
/** Where the new video comes from: the APK's camera or gallery, the browser's file. */
export type UnitVideoHandlers<Source> = {
  add(item: RepeatItem, source: Source): void;
  remove(item: RepeatItem, video: UnitVideo): void;
  view(item: RepeatItem, video: UnitVideo): void;
  /** What the strip says under the videos: uploading, waiting on the phone, or a failure. */
  noteOf(itemId: string): { text: string; failed: boolean } | null;
  /** Once the report exists in Portal: the tool needs its id. */
  canAdd: boolean;
  /** A draft only: Portal keeps the media of a published report. */
  canRemove: boolean;
};

/** Before spending the person's data: Portal's ticket refuses a longer one anyway. Unknown length is left to Portal. */
export const unitVideoLengthRefusal = (seconds?: number): string | null => (seconds !== undefined && seconds > UNIT_VIDEO_SECONDS ? `El video dura más de ${UNIT_VIDEO_SECONDS} segundos.` : null);

/** «Videos adicionales · opcional (2)», as the extra photos' strip. */
export const unitVideosTitle = (count: number): string => `Videos adicionales · opcional (${count})`;
export const unitVideosWaitingLine = (count: number): string => (count === 1 ? '1 video en el teléfono' : `${count} videos en el teléfono`);

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const VIDEO_MEDIUM = 'video';

/** One entry of `values.videos`: a url, and never another medium. */
function videoOf(raw: unknown): UnitVideo | null {
  const one = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const url = textOf(one.url);
  const medium = textOf(one.medio);
  if (!url || (medium && medium !== VIDEO_MEDIUM)) return null;
  return { id: textOf(one.id), url, thumbUrl: textOf(one.thumb_url), date: textOf(one.fecha), hour: textOf(one.hora), caption: textOf(one.descripcion) };
}

/** The unit's videos, or null when Portal's template has no videos section. */
export function unitVideosOf(item: Pick<RepeatItem, 'sections'>): UnitVideos | null {
  const section = item.sections.find((one) => one.form === UNIT_VIDEOS_FORM);
  if (!section) return null;
  const raw = section.values[UNIT_VIDEOS_FORM];
  const videos = (Array.isArray(raw) ? raw : []).map(videoOf).filter((one): one is UnitVideo => one !== null);
  return { section, videos, full: videos.length >= UNIT_VIDEOS_MAX };
}

/** The id `quitar_foto_de_informe` takes, on a draft only. */
export const removableVideoId = (document: Pick<FieldDocument, 'status'>, video: Pick<UnitVideo, 'id'>): string | null => (document.status === 'draft' && video.id ? video.id : null);

/** The viewer on a video; a swipe goes through the unit's other videos. */
export function unitVideoViewOf(videos: readonly UnitVideo[], url: string): { file: ViewableFile; siblings: ViewableFile[] } | null {
  const siblings = videos.map((one) => ({ url: one.url, name: [one.caption, one.hour].filter(Boolean).join(' · ') || UNIT_VIDEO_JOB_LABEL, mime: UNIT_VIDEO_MIME, ...(one.thumbUrl ? { thumbUrl: one.thumbUrl } : {}) }));
  const file = siblings.find((one) => one.url === url);
  return file ? { file, siblings } : null;
}

export type UnitVideoRequest = { kind: 'unit_video'; report_id: string; tramo_id: string; video_id: string; at?: string; descripcion?: string; forms: number };
export type UnitVideoTie = { reportId: string; unitId: string; videoId: string; at?: string; description?: string };

/** Exactly what `agregar_video_adicional` takes; the service comes from the server's door. */
export function unitVideoRequest({ reportId, unitId, videoId, at, description }: UnitVideoTie): UnitVideoRequest {
  const text = description?.trim() ?? '';
  return { kind: 'unit_video', report_id: reportId, tramo_id: unitId, video_id: videoId, ...(at ? { at } : {}), ...(text ? { descripcion: text } : {}), forms: FORMS_LEVEL };
}

/** A run of the client's app already pointed at the request: open, submit with nothing to fill, the late answer. */
export type UnitVideoDoor = {
  open(): Promise<{ ok: true; data: CommandOutcome } | { ok: false; status?: number; message?: string }>;
  submit(commandId: string, values: Record<string, string>): Promise<FormSubmitReply>;
  notice(commandId: string): Promise<CommandNotice | null>;
};
/** `noSignal`: nothing reached the server, so a queue waits for the signal instead of giving up. */
export type VideoAttach = { ok: true } | { ok: false; message: string; noSignal: boolean };

/** Portal's own refusal (the 5 cap, a file outside the service's Drive) is said as it is; anything else, the clear line. */
function attachOf(verdict: SaveVerdict, noSignal: boolean): VideoAttach {
  if (verdict.kind === 'confirm') return { ok: true };
  if (verdict.kind === 'refuse') return { ok: false, message: verdict.refusal.message, noSignal: false };
  return { ok: false, message: UNIT_VIDEO_FAILED, noSignal };
}

const NOT_PORTALS_WORD: SaveVerdict = { kind: 'retry' };

/** Only field errors are Portal's word; a bare HTTP failure (agentes 502 until José approves the tool) is the clear line. */
function replyAttach(reply: FormSubmitReply): VideoAttach | null {
  if (reply.ok || reply.errors) {
    const verdict = judgeReply(reply);
    return verdict.kind === 'wait' ? null : attachOf(verdict, false);
  }
  return attachOf(NOT_PORTALS_WORD, !reply.status);
}

async function attachSteps(door: UnitVideoDoor): Promise<VideoAttach> {
  const opened = await door.open();
  if (!opened.ok) return attachOf(NOT_PORTALS_WORD, !opened.status);
  const { commandId } = opened.data;
  const answered = replyAttach(await door.submit(commandId, {}));
  if (answered) return answered;
  const notice = await door.notice(commandId);
  return attachOf(judgeNotice(notice), notice === null);
}

/** `agregar_video_adicional` for an uploaded video; a repeated one is Portal's «ya estaba», a success. Never throws. */
export async function attachUnitVideo(door: UnitVideoDoor): Promise<VideoAttach> {
  try {
    return await attachSteps(door);
  } catch {
    return { ok: false, message: UNIT_VIDEO_FAILED, noSignal: true };
  }
}

/** What a waiting video keeps (APK field queue): the unit, the report and the capture's hour. */
export type UnitVideoPayload = { reportId: string; unitId: string; at: string; description?: string };

export function unitVideoJobOf(input: { key: string; scope: FieldJob['scope']; payload: UnitVideoPayload; file: FieldJobFile; now: number }): FieldJob {
  return newFieldJob({ key: input.key, kind: 'unit_video', scope: input.scope, label: UNIT_VIDEO_JOB_LABEL, payload: { ...input.payload }, files: [input.file], now: input.now });
}

function payloadOf(raw: Record<string, unknown>): UnitVideoPayload | null {
  const [reportId, unitId, at] = [textOf(raw.reportId), textOf(raw.unitId), textOf(raw.at)];
  if (!reportId || !unitId || !at) return null;
  const description = textOf(raw.description);
  return { reportId, unitId, at, ...(description ? { description } : {}) };
}

export type UnitVideoJobDeps = {
  /** The kept file to the service's Drive, with the job's key as `clientUploadId` (Portal answers the same file on a resend). */
  upload(file: FieldJobFile, clientUploadId: string): Promise<DriveUploadResult>;
  /** How the upload's run judges its failure (no signal waits, a refusal stops). */
  uploadVerdict(result: { ok: false; message: string }): FieldJobVerdict;
  attach(request: UnitVideoRequest): Promise<VideoAttach>;
};

/** The upload once (its id is kept in `done`), then the tie; no signal waits, anything else stops with its words. */
export async function sendUnitVideoJob(job: FieldJob, deps: UnitVideoJobDeps): Promise<FieldJobVerdict> {
  const payload = payloadOf(job.payload);
  if (!payload) return { outcome: 'refuse', message: UNIT_VIDEO_FAILED };
  let videoId = job.done.videoId;
  if (!videoId) {
    const file = job.files[0];
    if (!file) return { outcome: 'refuse', message: FILE_GONE };
    const uploaded = await deps.upload(file, job.key);
    if (!uploaded.ok) return deps.uploadVerdict(uploaded);
    if (!uploaded.mediaId) return { outcome: 'refuse', message: UNIT_VIDEO_FAILED };
    videoId = uploaded.mediaId;
  }
  const attached = await deps.attach(unitVideoRequest({ ...payload, videoId }));
  if (attached.ok) return { outcome: 'done' };
  const done = { videoId };
  return attached.noSignal ? { outcome: 'retry', reached: false, done } : { outcome: 'refuse', message: attached.message, done };
}

/** How many videos of this unit wait on the phone; a refused one is shown by the queue's strip. */
export const unitVideosWaiting = (queue: readonly FieldJob[], unitId: string): number => queue.filter((job) => job.kind === 'unit_video' && !job.refusal && job.payload.unitId === unitId).length;
