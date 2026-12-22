import { FORMS_LEVEL, withKeptConditions, type FieldConditions, commandScopePath, formSubmitFailure, stampFieldsOf, phoneShrinksPhoto, FORM_PHOTO_MAX_BYTES, formSendOf, type CommandGroup, type FieldJob, type PhotoFields, type PreparedForm, type QueuedOpen, type CommandOutcome, type CommandScope, type FormPhotoStamp, type FormPhotoUpload, type FormSubmitReply, type FormValues, type GeoPoint, type CommandsPlace, type PhotoProposal, type PreviewReply, type ShortcutValues } from '@lilachat/shared';
import { keptConditionsStore } from './keptConditions';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import * as FileSystem from 'expo-file-system/legacy';
import { shrinkPhotoFile } from '../shrinkPhoto';
import { subirPorXhr } from '../subidaXhr';

/** A selfie is small; a phone on a weak signal still gets a minute. */
const PHOTO_UPLOAD_TIMEOUT_MS = 60_000;
/** The server waits for the app; past this it is a network that does not answer. */
const OPEN_KEPT_MS = 25_000;
const SUBMIT_MS = 30_000;

/** The slash commands and actions of the apps (§c-bis), only what the admin enabled at that place (R160). */
export const spaceCommands = (jwt: string, spaceId: string, place: CommandsPlace) =>
  jsonCall<{ groups: CommandGroup[] }>(`${BASE_URL}/api/workspaces/${spaceId}/commands?${place === 'space' ? 'place=space' : `chat=${place.chatId}`}`, jwt);

/** `spoken`: said aloud to Lila (José 17/12); she proposes instead of posting. */
export const runCommand = (jwt: string, chatId: string, input: { appId: string; command: string; text: string; spoken?: boolean }) =>
  jsonCall<CommandOutcome>(`${BASE_URL}/api/chats/${chatId}/commands`, jwt, { method: 'POST', body: JSON.stringify({ app_id: input.appId, command: input.command, text: input.text, forms: FORMS_LEVEL, ...(input.spoken ? { spoken: true } : {}) }) });

/** A row of an answer only I saw (José 15/11): the server checks the line against the answer it kept. */
export const runAnswerCommand = (jwt: string, chatId: string, input: { commandId: string; line: string }) =>
  jsonCall<CommandOutcome>(`${BASE_URL}/api/chats/${chatId}/commands/${input.commandId}/line`, jwt, { method: 'POST', body: JSON.stringify({ line: input.line, forms: FORMS_LEVEL }) });

/** A row of a stored card: the server finds its app and checks the line is on the card. */
export const runCardCommand = (jwt: string, chatId: string, input: { seq: number; line: string }) =>
  jsonCall<CommandOutcome>(`${BASE_URL}/api/chats/${chatId}/card-commands`, jwt, { method: 'POST', body: JSON.stringify({ seq: input.seq, line: input.line, forms: FORMS_LEVEL }) });

/** «Enviar al canal»: the app posts in the channel the answer only I saw. */
export const shareCommandAnswer = (jwt: string, chatId: string, commandId: string) => jsonCall<{ seq: number }>(`${BASE_URL}/api/chats/${chatId}/commands/${commandId}/share`, jwt, { method: 'POST', body: '{}' });

/** An action of the space's ⚡ or a chat's «+» (R160); a global command from the ⚡ goes with no text. `values`: what the place it was tapped from knows. */
export const runShortcut = (jwt: string, scope: CommandScope, input: { kind: 'shortcut' | 'command'; appId: string; key: string }, values?: ShortcutValues, /** The key of what will be sent with it, and how long to wait (`offline/`). */ send?: { key: string; limitMs: number }) =>
  input.kind === 'command'
    ? jsonCall<CommandOutcome>(`${BASE_URL}${commandScopePath(scope)}/commands`, jwt, { method: 'POST', body: JSON.stringify({ app_id: input.appId, command: input.key, text: '', forms: FORMS_LEVEL }) })
    : jsonCall<CommandOutcome>(`${BASE_URL}${commandScopePath(scope)}/shortcuts`, jwt, { method: 'POST', body: JSON.stringify({ app_id: input.appId, shortcut: input.key, forms: FORMS_LEVEL, ...(values ? { values } : {}), ...(send ? { send_key: send.key } : {}) }) }, send?.limitMs);

/** A form kept without signal: its run by its own key, however many times it is opened (José 17/12). */
export function openQueuedForm(jwt: string, job: FieldJob) {
  const { scope, row, values, placeValues } = formSendOf(job);
  return jsonCall<QueuedOpen>(`${BASE_URL}${commandScopePath(scope)}/queued-forms`, jwt, { method: 'POST', body: JSON.stringify({ app_id: row.appId, shortcut: row.key, forms: FORMS_LEVEL, send_key: job.key, draft: values, ...(placeValues ? { values: placeValues } : {}) }) }, OPEN_KEPT_MS);
}
/** The forms of a place with their lists, for this phone to keep. */
export const askFormCopies = (jwt: string, scope: CommandScope, appId: string, shortcuts: readonly string[], limitMs: number) =>
  jsonCall<{ forms: PreparedForm[] }>(`${BASE_URL}${commandScopePath(scope)}/form-copies`, jwt, { method: 'POST', body: JSON.stringify({ app_id: appId, shortcuts }) }, limitMs);

/** `x-refresh`: the app sends the form again for this draft, on the same command (agentes 2483da7). */
export const refreshAppForm = (jwt: string, scope: CommandScope, commandId: string, values: FormValues, limitMs?: number) =>
  jsonCall<CommandOutcome>(`${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/refresh`, jwt, { method: 'POST', body: JSON.stringify({ values }) }, limitMs);

/** `x-preview`: the app's summary of the draft; an empty one when it cannot answer. */
export const previewAppForm = (jwt: string, scope: CommandScope, commandId: string, values: FormValues) =>
  jsonCall<PreviewReply>(`${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/preview`, jwt, { method: 'POST', body: JSON.stringify({ values }) });

/** The size on disk, or null when it cannot be read. */
async function fileSizeOf(uri: string): Promise<number | null> {
  const info = await FileSystem.getInfoAsync(uri).catch(() => null);
  return info?.exists && typeof info.size === 'number' ? info.size : null;
}

/**
 * A form's photo, the moment it is taken: made lighter with Portal's standard
 * (28/10), then read from disk by the native multipart, never through JS memory.
 */
export async function uploadFormPhoto(jwt: string, scope: CommandScope, commandId: string, photo: { uri: string; mime: string }, stamp?: FormPhotoStamp): Promise<FormPhotoUpload> {
  const name = photo.mime === 'application/pdf' ? 'voucher.pdf' : photo.mime === 'image/png' ? 'foto.png' : 'foto.jpg';
  // A stamped photo goes whole: the server shrinks it once while it burns the stamp (José 12/11).
  const whole = !phoneShrinksPhoto(stamp, await fileSizeOf(photo.uri), FORM_PHOTO_MAX_BYTES);
  const shrunk = await shrinkPhotoFile({ uri: photo.uri, mimeType: photo.mime, fileName: name }, { hd: whole });
  try {
    return await sendFormPhoto(jwt, scope, commandId, { uri: shrunk.uri, name: shrunk.fileName, mime: shrunk.mimeType }, stampFieldsOf(stamp));
  } finally {
    if (shrunk.temporary) await FileSystem.deleteAsync(shrunk.uri, { idempotent: true }).catch(() => undefined);
  }
}

/** A photo as it is on disk, with what the server burns into it. */
export async function sendFormPhoto(jwt: string, scope: CommandScope, commandId: string, photo: { uri: string; name: string; mime: string }, fields: PhotoFields): Promise<FormPhotoUpload> {
  const form = new FormData();
  form.append('file', { uri: photo.uri, name: photo.name, type: photo.mime } as unknown as Blob);
  // The server burns the hour, and the place when there is one (pending 94).
  Object.entries(fields).forEach(([name, value]) => form.append(name, value));
  const reply = await subirPorXhr({ url: `${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/files`, token: jwt, form, timeoutMs: PHOTO_UPLOAD_TIMEOUT_MS });
  if (reply.tipo === 'fallo') return { ok: false, message: reply.motivo };
  const fileId = reply.payload.fileId;
  if (reply.status >= 200 && reply.status < 300 && typeof fileId === 'string') return { ok: true, fileId };
  return { ok: false, status: reply.status, message: typeof reply.payload.message === 'string' ? reply.payload.message : 'No se pudo subir la foto.' };
}

/** The street and the weather where the phone is, for a report's «Información de control» (José 12/11); `null` when they do not arrive. */
export const readFieldConditions = (jwt: string, point: GeoPoint): Promise<FieldConditions | null> => withKeptConditions((asked) => askFieldConditions(jwt, asked), keptConditionsStore)(point);

/** Without signal the last answer of this place and hour fills them (lilachat 22/12): `withKeptConditions`. */
async function askFieldConditions(jwt: string, point: GeoPoint): Promise<FieldConditions | null> {
  const query = new URLSearchParams({ lat: String(point.lat), lng: String(point.lng) });
  try {
    const response = await fetch(`${BASE_URL}/api/field-conditions?${query}`, { headers: { Authorization: `Bearer ${jwt}` } });
    return response.ok ? ((await response.json()) as FieldConditions) : null;
  } catch {
    return null;
  }
}

/** The address of a reading, for the camera of a signing; `null` when it does not arrive. */
export async function readFormPlace(jwt: string, scope: CommandScope, commandId: string, point: GeoPoint): Promise<string | null> {
  const query = `lat=${point.lat}&lng=${point.lng}&precision=${point.precision}`;
  try {
    const response = await fetch(`${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/place?${query}`, { headers: { Authorization: `Bearer ${jwt}` } });
    return response.ok ? ((await response.json()) as { place?: string | null }).place ?? null : null;
  } catch {
    return null;
  }
}

/** A little over what the server waits for agentes (13 s for a receipt). */
const PHOTO_READ_WAIT_MS = 15_000;
/** What agentes reads from a photo of the form, as a proposal (José 16/12); `null` for anything else: the person types it. */
export async function readPhotoOfForm(jwt: string, scope: CommandScope, commandId: string, fileId: string): Promise<PhotoProposal> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PHOTO_READ_WAIT_MS);
  try {
    const response = await fetch(`${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/read`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ fileId }), signal: abort.signal });
    return response.ok ? (((await response.json()) as { reading?: PhotoProposal }).reading ?? null) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Sending is the person's confirmation; a 422 brings what to fix, field by field. */
export async function submitAppForm(jwt: string, scope: CommandScope, commandId: string, values: FormValues, kept: { /** When it was done, for one sent later by the queue. */ doneAt?: string; limitMs?: number } = {}): Promise<FormSubmitReply> {
  try {
    const when = kept.doneAt ? { done_at: kept.doneAt, sent_at: new Date().toISOString() } : {};
    const response = await fetch(`${BASE_URL}${commandScopePath(scope)}/commands/${commandId}/form`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ values, ...when }), signal: AbortSignal.timeout(kept.limitMs ?? SUBMIT_MS) });
    const data = (await response.json().catch(() => ({}))) as CommandOutcome & { errors?: Record<string, string>; message?: string; code?: string; retry_after_s?: number };
    if (response.ok) return { ok: true, outcome: data };
    return formSubmitFailure(response.status, data, 'No se pudo enviar.');
  } catch {
    return { ok: false, message: 'Sin conexión. Inténtalo de nuevo.' };
  }
}
