import { FORMS_LEVEL, withKeptConditions, type FieldConditions, commandScopePath, formSubmitFailure, stampFieldsOf, phoneShrinksPhoto, FORM_PHOTO_MAX_BYTES, formSendOf, type CommandGroup, type FieldJob, type PreparedForm, type QueuedOpen, type CommandOutcome, type CommandScope, type FormPhotoStamp, type FormPhotoUpload, type FormSubmitReply, type FormValues, type GeoPoint, type CommandsPlace, type PhotoProposal, type PreviewReply, type ShortcutValues } from '@lilachat/shared';
import { keptConditionsStore } from './keptConditions';
import { api } from '../../api';
import { shrinkPhotoBlob } from '../shrinkPhoto';

/** The slash commands and actions of the apps (§c-bis), only what the admin enabled at that place (R160). */
export const spaceCommands = (jwt: string, spaceId: string, place: CommandsPlace) =>
  api<{ groups: CommandGroup[] }>(`/workspaces/${spaceId}/commands?${place === 'space' ? 'place=space' : `chat=${place.chatId}`}`, { jwt });

/** `spoken`: said aloud to Lila (José 17/12); she proposes instead of posting. */
export const runCommand = (jwt: string, chatId: string, input: { appId: string; command: string; text: string; spoken?: boolean }) =>
  api<CommandOutcome>(`/chats/${chatId}/commands`, { jwt, body: { app_id: input.appId, command: input.command, text: input.text, forms: FORMS_LEVEL, ...(input.spoken ? { spoken: true } : {}) } });

/** A row of an answer only I saw (José 15/11): the server checks the line against the answer it kept. */
export const runAnswerCommand = (jwt: string, chatId: string, input: { commandId: string; line: string }) =>
  api<CommandOutcome>(`/chats/${chatId}/commands/${input.commandId}/line`, { jwt, body: { line: input.line, forms: FORMS_LEVEL } });

/** A row of a stored card: the server finds its app and checks the line is on the card. */
export const runCardCommand = (jwt: string, chatId: string, input: { seq: number; line: string }) =>
  api<CommandOutcome>(`/chats/${chatId}/card-commands`, { jwt, body: { seq: input.seq, line: input.line, forms: FORMS_LEVEL } });

/** «Enviar al canal»: the app posts in the channel the answer only I saw. */
export const shareCommandAnswer = (jwt: string, chatId: string, commandId: string) => api<{ seq: number }>(`/chats/${chatId}/commands/${commandId}/share`, { jwt, body: {} });

/** `api()` paths are under `/api` already. */
const pathOf = (scope: CommandScope) => commandScopePath(scope).replace(/^\/api/, '');

/** An action of the space's ⚡ or a chat's «+» (R160); a global command from the ⚡ goes with no text. `values`: what the place it was tapped from knows. */
export const runShortcut = (jwt: string, scope: CommandScope, input: { kind: 'shortcut' | 'command'; appId: string; key: string }, values?: ShortcutValues, /** The key of what will be sent with it, and how long to wait (`offline/`). */ send?: { key: string; signal?: AbortSignal }) =>
  input.kind === 'command'
    ? api<CommandOutcome>(`${pathOf(scope)}/commands`, { jwt, body: { app_id: input.appId, command: input.key, text: '', forms: FORMS_LEVEL } })
    : api<CommandOutcome>(`${pathOf(scope)}/shortcuts`, { jwt, body: { app_id: input.appId, shortcut: input.key, forms: FORMS_LEVEL, ...(values ? { values } : {}), ...(send ? { send_key: send.key } : {}) }, ...(send?.signal ? { signal: send.signal } : {}) });

/** A form kept without signal: its run by its own key, however many times it is opened (José 17/12). */
export function openQueuedForm(jwt: string, job: FieldJob, signal: AbortSignal) {
  const { scope, row, values, placeValues } = formSendOf(job);
  return api<QueuedOpen>(`${pathOf(scope)}/queued-forms`, { jwt, signal, body: { app_id: row.appId, shortcut: row.key, forms: FORMS_LEVEL, send_key: job.key, draft: values, ...(placeValues ? { values: placeValues } : {}) } });
}
/** The forms of a place with their lists, for this browser to keep. */
export const askFormCopies = (jwt: string, scope: CommandScope, appId: string, shortcuts: readonly string[], signal: AbortSignal) => api<{ forms: PreparedForm[] }>(`${pathOf(scope)}/form-copies`, { jwt, signal, body: { app_id: appId, shortcuts } });

/** `x-refresh`: the app sends the form again for this draft, on the same command (agentes 2483da7). */
export const refreshAppForm = (jwt: string, scope: CommandScope, commandId: string, values: FormValues, signal?: AbortSignal) => api<CommandOutcome>(`${pathOf(scope)}/commands/${commandId}/refresh`, { jwt, body: { values }, ...(signal ? { signal } : {}) });

/** `x-preview`: the app's summary of the draft; an empty one when it cannot answer. */
export const previewAppForm = (jwt: string, scope: CommandScope, commandId: string, values: FormValues) => api<PreviewReply>(`${pathOf(scope)}/commands/${commandId}/preview`, { jwt, body: { values } });

/** The street and the weather where the phone is, for a report's «Información de control» (José 12/11); `null` when they do not arrive. */
export const readFieldConditions = (jwt: string, point: GeoPoint): Promise<FieldConditions | null> => withKeptConditions((asked) => askFieldConditions(jwt, asked), keptConditionsStore)(point);

/** Without signal the last answer of this place and hour fills them (lilachat 22/12): `withKeptConditions`. */
async function askFieldConditions(jwt: string, point: GeoPoint): Promise<FieldConditions | null> {
  const query = new URLSearchParams({ lat: String(point.lat), lng: String(point.lng) });
  try {
    const response = await fetch(`/api/field-conditions?${query}`, { headers: { Authorization: `Bearer ${jwt}` } });
    return response.ok ? ((await response.json()) as FieldConditions) : null;
  } catch {
    return null;
  }
}

/** The address of a reading, for the camera of a signing; `null` when it does not arrive. */
export async function readFormPlace(jwt: string, scope: CommandScope, commandId: string, point: GeoPoint): Promise<string | null> {
  const query = new URLSearchParams({ lat: String(point.lat), lng: String(point.lng), precision: String(point.precision) });
  try {
    const response = await fetch(`${commandScopePath(scope)}/commands/${commandId}/place?${query}`, { headers: { Authorization: `Bearer ${jwt}` } });
    return response.ok ? ((await response.json()) as { place?: string | null }).place ?? null : null;
  } catch {
    return null;
  }
}

/** A form's photo, the moment it is picked, lighter with Portal's standard (28/10): the form then carries its id. */
export async function uploadFormPhoto(jwt: string, scope: CommandScope, commandId: string, file: Blob, stamp?: FormPhotoStamp): Promise<FormPhotoUpload> {
  const name = file instanceof File ? file.name : 'foto.jpg';
  // A stamped photo goes whole: the server shrinks it once while it burns the stamp (José 12/11).
  const photo = await shrinkPhotoBlob(file, name, { hd: !phoneShrinksPhoto(stamp, file.size, FORM_PHOTO_MAX_BYTES) });
  // A signing's selfie: the server burns its hour and this place into it (pending 94).
  return sendFormPhoto(jwt, scope, commandId, photo, stampFieldsOf(stamp));
}

/** A photo as it is, with what the server burns into it. */
export async function sendFormPhoto(jwt: string, scope: CommandScope, commandId: string, photo: { blob: Blob; name: string }, stampFields: Record<string, string>, signal?: AbortSignal): Promise<FormPhotoUpload> {
  const body = new FormData();
  body.append('file', photo.blob, photo.name);
  Object.entries(stampFields).forEach(([name, value]) => body.append(name, value));
  try {
    const response = await fetch(`${commandScopePath(scope)}/commands/${commandId}/files`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body, signal });
    const data = (await response.json().catch(() => ({}))) as { fileId?: string; message?: string };
    return response.ok && data.fileId ? { ok: true, fileId: data.fileId } : { ok: false, status: response.status, message: data.message ?? 'No se pudo subir la foto.' };
  } catch {
    return { ok: false, message: 'Sin conexión. Revisa tu internet.' };
  }
}

/** A little over what the server waits for agentes (13 s for a receipt). */
const PHOTO_READ_WAIT_MS = 15_000;
/** What agentes reads from a photo of the form, as a proposal (José 16/12); `null` for anything else: the person types it. */
export async function readPhotoOfForm(jwt: string, scope: CommandScope, commandId: string, fileId: string): Promise<PhotoProposal> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PHOTO_READ_WAIT_MS);
  try {
    const response = await fetch(`${commandScopePath(scope)}/commands/${commandId}/read`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ fileId }), signal: abort.signal });
    return response.ok ? (((await response.json()) as { reading?: PhotoProposal }).reading ?? null) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Sending is the person's confirmation; a 422 brings what to fix, field by field. */
export async function submitAppForm(jwt: string, scope: CommandScope, commandId: string, values: FormValues, kept: { /** When it was done, for one sent later by the queue. */ doneAt?: string; signal?: AbortSignal } = {}): Promise<FormSubmitReply> {
  try {
    const when = kept.doneAt ? { done_at: kept.doneAt, sent_at: new Date().toISOString() } : {};
    const response = await fetch(`${commandScopePath(scope)}/commands/${commandId}/form`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` }, body: JSON.stringify({ values, ...when }), signal: kept.signal });
    const data = (await response.json().catch(() => ({}))) as CommandOutcome & { errors?: Record<string, string>; message?: string; code?: string; retry_after_s?: number };
    if (response.ok) return { ok: true, outcome: data };
    return formSubmitFailure(response.status, data, 'No se pudo enviar.');
  } catch {
    return { ok: false, message: 'Sin conexión. Revisa tu internet.' };
  }
}
