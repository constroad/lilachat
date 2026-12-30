import { FORMS_LEVEL } from './appForms.js';
import type { FormSubmitReply } from './appActions.js';
import type { CommandNotice, CommandOutcome, CommandResponse } from './botCommands.js';

/**
 * A photo or a video sent straight to a service's Drive (José, 06/11: videos
 * never go in a report). `subir_al_drive` answers a ticket, the file goes from
 * the phone to Portal and never through Lilachat. The ticket's address is a
 * secret: it lives in the answer to the one who asked and is not stored. PURE.
 */
export type DriveUpload = { url: string; method: 'POST'; fields: Record<string, string>; fileField: string; expiresAt: string; maxBytes: number; maxSeconds: number; mimeTypes: string[] };
export type DriveUploadRequest = { kind: 'drive_upload'; forms: number };
/** What the phone knows of a file before sending it; what it does not know is left to Portal. */
export type DriveFileFacts = { mime: string; sizeBytes?: number; seconds?: number };
/** `mediaId`: the file's id in Portal, when it answers one (o-06 sends it as evidence). */
export type DriveUploadResult = { ok: true; mediaId?: string } | { ok: false; message: string };
export type DriveUploadDeps<F> = {
  open(): Promise<{ ok: true; data: CommandOutcome } | { ok: false; message?: string }>;
  submit(commandId: string): Promise<FormSubmitReply>;
  notice(commandId: string): Promise<CommandNotice | null>;
  /** No `status`: nothing came back. `message`: what Portal said, or what stopped the phone. */
  send(upload: DriveUpload, file: F, clientUploadId: string): Promise<{ status?: number; message?: string; mediaId?: string }>;
};

export const DRIVE_UPLOAD_FAILED = 'No se pudo subir el archivo. Revisa tu señal y vuelve a intentarlo.';
export const DRIVE_UPLOAD_DONE = 'Archivo subido al Drive.';
export const DRIVE_UPLOADING = 'Subiendo…';
/** The web has no field queue (José 30/12): without a connection it says so instead of failing in silence. */
export const DRIVE_UPLOAD_NEEDS_CONNECTION = 'Sin conexión. Para subir al Drive hace falta conexión.';
/** A file never seen in this browser cannot open offline; a photo seen before can. */
export const DRIVE_OPEN_NEEDS_CONNECTION = 'Sin conexión. Este archivo se abre cuando vuelva la conexión.';
/** José 26/11: at a site without signal the file waits on the phone and goes up by itself. */
export const DRIVE_QUEUED = 'Guardado en el teléfono. Se sube al Drive solo, apenas haya señal.';
/** The line of a waiting file in the service's queue. */
export function driveJobLabel(mime: string): string {
  if (mime.startsWith('video/')) return 'Video al Drive';
  if (mime.startsWith('image/')) return 'Foto al Drive';
  return 'Documento al Drive';
}
/** «Subiendo… 40 %»: a video can take minutes in the field. */
export const driveUploadingLine = (ratio: number): string => (ratio > 0 ? `${DRIVE_UPLOADING} ${Math.round(ratio * 100)} %` : DRIVE_UPLOADING);
/** What the phone's camera records at most: Portal says it again in each ticket. */
export const DRIVE_VIDEO_SECONDS = 60;

const NOT_ALLOWED = 'Ese tipo de archivo no se puede subir al Drive.';
const EXPIRED = 410;
const BYTES_PER_MB = 1_048_576;
const FIELD_MAX = 64;
const FAILURES: Record<number, string> = { [EXPIRED]: 'La subida venció. Vuelve a intentarlo.', 413: 'El archivo pesa demasiado.', 415: NOT_ALLOWED, 409: 'Ese archivo ya se está subiendo.' };
/** Written by hand: `URL` has no `hostname` on every phone. No user part, ours or a subdomain of ours. */
const OUR_ADDRESS = /^https:\/\/([a-z0-9-]+\.)*constroad\.com(:\d+)?\//i;
const MEDIA_TYPE = /^(image|video)\/[a-z0-9.+-]+$/i;
export const KMZ_TYPE = 'application/vnd.google-earth.kmz';
export const KML_TYPE = 'application/vnd.google-earth.kml+xml';
/** The traces «Importar» sends (o-12): Portal announces them in every ticket since 07/11. */
const TRACE_TYPES: readonly string[] = [KMZ_TYPE, KML_TYPE];
/**
 * Jeremy via José 13/11: documents go to the service Drive too. By extension, because Android and
 * some browsers send a PDF or an Excel as `application/octet-stream` or with no type at all.
 */
const DOCUMENT_TYPES: Readonly<Record<string, string>> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const DOCUMENT_MIME_TYPES: readonly string[] = Object.values(DOCUMENT_TYPES);
/** What the Drive's «Documento» picker offers. */
export const DRIVE_DOCUMENT_ACCEPT = [...DOCUMENT_MIME_TYPES, ...Object.keys(DOCUMENT_TYPES).map((extension) => `.${extension}`)].join(',');
export const DRIVE_DOCUMENT_MIME_TYPES = DOCUMENT_MIME_TYPES;

/** The document type of a file by its extension; null for anything that is not a document. */
export function documentTypeOf(name: string, type: string): string | null {
  const byName = DOCUMENT_TYPES[name.split('.').pop()?.toLowerCase() ?? ''];
  if (byName) return byName;
  return DOCUMENT_MIME_TYPES.includes(type) ? type : null;
}

const isAnnouncedType = (one: string): boolean => MEDIA_TYPE.test(one) || TRACE_TYPES.includes(one) || DOCUMENT_MIME_TYPES.includes(one);

const isPositive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isShortText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= FIELD_MAX;

function fieldsOf(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  return entries.every(([, value]) => typeof value === 'string') ? Object.fromEntries(entries as [string, string][]) : null;
}

/** The ticket as agentes passes it, with closed keys. Anything off the contract is no ticket at all. */
export function driveUploadOf(raw: unknown): DriveUpload | null {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { url, fileField, expiresAt, maxBytes, maxSeconds, mimeTypes } = input;
  const fields = fieldsOf(input.fields);
  const types = Array.isArray(mimeTypes) ? mimeTypes.filter((one): one is string => typeof one === 'string' && isAnnouncedType(one)) : [];
  const dated = typeof expiresAt === 'string' && !Number.isNaN(Date.parse(expiresAt));
  if (typeof url !== 'string' || !OUR_ADDRESS.test(url) || input.method !== 'POST' || !fields || !isShortText(fileField)) return null;
  if (!dated || !isPositive(maxBytes) || !isPositive(maxSeconds) || !types.length) return null;
  return { url, method: 'POST', fields, fileField, expiresAt, maxBytes, maxSeconds, mimeTypes: types };
}

/** Any positive number: a photo-only ticket refuses every video by its type before the length matters. */
const PHOTO_ONLY_SECONDS = 1;

/**
 * Portal's photo-only ticket as its structured answer carries it (`data.upload`,
 * the additional area's 15/11): it has no `maxSeconds` because no video goes on it.
 */
export function photoUploadOf(raw: unknown): DriveUpload | null {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const ticket = driveUploadOf({ maxSeconds: PHOTO_ONLY_SECONDS, ...input });
  return ticket && ticket.mimeTypes.every((one) => one.startsWith('image/')) ? ticket : null;
}

export const driveUploadRequest = (): DriveUploadRequest => ({ kind: 'drive_upload', forms: FORMS_LEVEL });

/** Portal's upload tickets (the visit's since 14/11): the only addresses Lilachat's server forwards a stamped shot to (José 12/11). */
const PORTAL_TICKET_PATH = /^https:\/\/([a-z0-9-]+\.)*constroad\.com(:\d+)?\/api\/public\/(service-drive-upload|observation-evidence-upload|additional-area-upload|site-visit-upload|plant-dispatch-evidence)\/[^/?#]+$/i;
export const isPortalUploadTicket = (url: unknown): url is string => typeof url === 'string' && PORTAL_TICKET_PATH.test(url);

/** Why a file does not go, before spending the person's data on it. */
export function driveFileRefusal(upload: DriveUpload, file: DriveFileFacts): string | null {
  if (!upload.mimeTypes.includes(file.mime)) return NOT_ALLOWED;
  if (file.sizeBytes !== undefined && file.sizeBytes > upload.maxBytes) return `El archivo pesa más de ${Math.round(upload.maxBytes / BYTES_PER_MB)} MB.`;
  if (file.mime.startsWith('video/') && file.seconds !== undefined && file.seconds > upload.maxSeconds) return `El video dura más de ${upload.maxSeconds} segundos.`;
  return null;
}

const refusalOf = (reply: Extract<FormSubmitReply, { ok: false }>, failed: string): string => reply.errors?._ ?? Object.values(reply.errors ?? {})[0] ?? reply.message ?? failed;

/** What it takes to open a run of the client's app, confirm it and hear its answer. */
export type FormRunDeps = Pick<DriveUploadDeps<unknown>, 'open' | 'submit' | 'notice'>;

/** A new run each time: agentes answers a repeated one with its text alone. `failed` is said when nothing usable came back. */
export async function formRunAnswer(deps: FormRunDeps, failed: string): Promise<{ response: CommandResponse } | { message: string }> {
  const opened = await deps.open();
  if (!opened.ok) return { message: failed };
  const { commandId } = opened.data;
  const reply = await deps.submit(commandId);
  if (!reply.ok) return { message: refusalOf(reply, failed) };
  const { outcome } = reply;
  if (outcome.outcome === 'failed') return { message: outcome.message ?? failed };
  const response = outcome.outcome === 'pending' ? (await deps.notice(commandId))?.response : outcome.response;
  return response ? { response } : { message: failed };
}

async function ticketOf<F>(deps: DriveUploadDeps<F>): Promise<{ upload: DriveUpload } | { message: string }> {
  const answer = await formRunAnswer(deps, DRIVE_UPLOAD_FAILED);
  if ('message' in answer) return answer;
  return answer.response.upload ? { upload: answer.response.upload } : { message: DRIVE_UPLOAD_FAILED };
}

/** What Portal's answer to a file means to the person. */
export const uploadFailure = (status?: number, message?: string): string => FAILURES[status ?? 0] ?? message ?? DRIVE_UPLOAD_FAILED;

/** One ticket and one send: `null` asks for a new ticket. */
async function attempt<F>(deps: DriveUploadDeps<F>, file: { source: F; facts: DriveFileFacts }, clientUploadId: string): Promise<DriveUploadResult | null> {
  const ticket = await ticketOf(deps);
  if ('message' in ticket) return { ok: false, message: ticket.message };
  const refusal = driveFileRefusal(ticket.upload, file.facts);
  if (refusal) return { ok: false, message: refusal };
  const { status, message, mediaId } = await deps.send(ticket.upload, file.source, clientUploadId);
  if (status === EXPIRED) return null;
  if (status && status < 300) return mediaId ? { ok: true, mediaId } : { ok: true };
  return { ok: false, message: uploadFailure(status, message) };
}

/** The same `clientUploadId` on a retry: Portal answers the file it already has. */
export async function uploadToDrive<F>(deps: DriveUploadDeps<F>, file: { source: F; facts: DriveFileFacts }, clientUploadId: string): Promise<DriveUploadResult> {
  return (await attempt(deps, file, clientUploadId)) ?? (await attempt(deps, file, clientUploadId)) ?? { ok: false, message: FAILURES[EXPIRED]! };
}
