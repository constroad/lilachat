import type { CommandOutcome, CommandResponse, CommandScope } from './botCommands.js';
import type { FormSubmitReply, ShortcutRow, ShortcutValues } from './appActions.js';
import { formFields, type AppForm, type FormField, type FormSchemaProperty, type FormValues } from './appForms.js';
import { withoutKnownFields } from './appFormKnown.js';
import { FIELD_JOB_GAVE_UP, newFieldJob, type FieldJob, type FieldJobFile, type FieldJobVerdict } from './fieldQueue.js';
import type { FormPhotoUpload } from './reportQueue.js';

/**
 * A form of the ⚡ without signal (José 17/12: a plant worker could not register a material that arrived because the
 * wifi did not reach him). The phone keeps a copy of each form; what is sent is a FACT with its own key, kept on disk
 * with its photos, that leaves once when the network comes back. PURE: the app and the web give the disk and the wire.
 */
export const OFFLINE_FORMS: ReadonlySet<string> = new Set(['registrar_recepcion_material', 'registrar_medida_tanque', 'registrar_horometro', 'registrar_consumo', 'registrar_gasto', 'registrar_gasto_de_servicio', 'registrar_pago', 'registrar_asistencia', 'registrar_movimiento_material']);
export const worksOffline = (row: Pick<ShortcutRow, 'kind' | 'key'>): boolean => row.kind === 'shortcut' && OFFLINE_FORMS.has(row.key);

export const KEPT_TITLE = 'Guardado en el teléfono';
export const KEPT_LINE = 'Guardado en el teléfono. Se envía al volver la señal.';
export const NO_COPY_LINE = 'Sin señal. Este formulario todavía no está guardado en el teléfono: ábrelo una vez con señal.';

// ---------------------------------------------------------------- copies

export type SavedForm = { savedAt: number; appId: string; appName: string; response: CommandResponse; /** The form as it comes back for each answer that reloads it (`x-refresh`), by `variantKey`. */ variants: Record<string, CommandResponse> };

export const scopeKeyOf = (scope: CommandScope): string => ('chatId' in scope ? `c-${scope.chatId}` : `s-${scope.workspaceId}`);
export const formCopyKey = (scope: CommandScope, row: Pick<ShortcutRow, 'appId' | 'key'>): string => `${scopeKeyOf(scope)}.${row.appId}.${row.key}`;
/**
 * The copy of a form as a place opens it (a service's «Cuenta», José 22/12): nobody answers `forms.prefetch` for it, so
 * the form opened with network is the one kept, one per place. It lives and leaves with the form's own copy.
 */
const PLACED = '@';
export const placedCopyKey = (scope: CommandScope, row: Pick<ShortcutRow, 'appId' | 'key'>, values: ShortcutValues): string =>
  `${formCopyKey(scope, row)}${PLACED}${Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, value]) => `${name}=${String(value)}`.replace(/[^\w=-]/g, '_')).join('&')}`;
/** The name of a kept copy as the form's own: a place's copy goes when its form is no longer offered. */
export const copyOwnerOf = (name: string): string => name.replace(/@[\w=&-]*/, '');

/** The answers that reload a form, as the key of its copy; `null` while none of them is picked. */
export function variantKey(fields: readonly FormField[], values: FormValues): string | null {
  const picked = fields.filter((field) => field.refresh).flatMap((field) => (values[field.name] === undefined || values[field.name] === '' ? [] : [[field.name, values[field.name]]]));
  return picked.length ? JSON.stringify(picked) : null;
}

const LIMA = { timeZone: 'America/Lima' } as const;
const dayKey = new Intl.DateTimeFormat('en-CA', { ...LIMA, year: 'numeric', month: '2-digit', day: '2-digit' });
const hourWords = new Intl.DateTimeFormat('es-PE', { ...LIMA, hour: '2-digit', minute: '2-digit', hour12: false });
const dayWords = new Intl.DateTimeFormat('es-PE', { ...LIMA, day: '2-digit', month: '2-digit' });
const momentWords = new Intl.DateTimeFormat('es-PE', { ...LIMA, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const limaDay = (ms: number): string => dayKey.format(ms);
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** What was true only when the copy was taken: how each person's day went, the hours it proposed and, another day, its dates. */
function agedProperty(property: FormSchemaProperty, anotherDay: boolean): FormSchemaProperty {
  const { 'x-status': _status, ...rest } = property;
  // An hour is old at once: a copy of 6:00 never dates at 6:00 what was done at 14:00 (agentes 17/12). It starts at now, like one without a default.
  const isHour = rest.format === 'time' || rest.format === 'date-time';
  const isOld = isHour || (anotherDay && rest.format === 'date');
  if (rest.type !== 'string' || !isOld || rest['x-refresh']) return rest;
  const { default: _default, ...dateless } = rest;
  return dateless;
}

export function agedForm(form: AppForm, savedAt: number, now: number): AppForm {
  const schema = form.schema as AppForm['schema'] & { properties?: Record<string, FormSchemaProperty> };
  const anotherDay = limaDay(savedAt) !== limaDay(now);
  const properties = Object.fromEntries(Object.entries(schema.properties ?? {}).map(([name, property]) => [name, isRecord(property) ? agedProperty(property, anotherDay) : property]));
  return { ...form, schema: { ...schema, properties } as AppForm['schema'] };
}

/** «Sin señal · opciones guardadas hoy a las 07:40». */
export function copyLine(savedAt: number, now: number): string {
  const at = new Date(savedAt);
  const hour = hourWords.format(at);
  const day = limaDay(savedAt) === limaDay(now) ? 'hoy' : `el ${dayWords.format(at)}`;
  return `Sin señal · opciones guardadas ${day} a las ${hour}`;
}

/** Without signal, only the companies whose lists are saved are offered: another one would open on an empty step. */
function offeringSaved(form: AppForm, variants: SavedForm['variants']): AppForm {
  const saved = new Set(Object.keys(variants).flatMap((key) => (JSON.parse(key) as [string, unknown][]).map(([name, value]) => `${name}=${String(value)}`)));
  if (!saved.size) return form;
  const properties = Object.fromEntries(Object.entries(form.schema.properties ?? {}).map(([name, property]) => [name, property['x-refresh'] && Array.isArray(property.oneOf) ? { ...property, oneOf: property.oneOf.filter((option) => saved.has(`${name}=${String((option as { const?: unknown }).const)}`)) } : property]));
  return { ...form, schema: { ...form.schema, properties } };
}

/** The copy as the form opens without signal, saying when it is from. */
export function openedCopy(copy: SavedForm, response: CommandResponse, now: number): CommandResponse {
  const line = copyLine(copy.savedAt, now);
  return { ...response, form: offeringSaved(agedForm(response.form!, copy.savedAt, now), copy.variants), text: response.text ? `${line}. ${response.text}` : line };
}

/**
 * The copy as a place that already knows an answer opens it (a service's «Cuenta», José 22/12: an expense without signal
 * said «los gastos no están activos»): the lists kept for that answer, without the fields the place answers. Those
 * ride with the send (`placeValues`), as they do with network.
 */
export function placedCopy(copy: SavedForm, values: ShortcutValues | undefined, now: number): CommandResponse {
  if (!values) return openedCopy(copy, copy.response, now);
  const key = variantKey(formFields(copy.response.form!), values);
  const opened = openedCopy(copy, (key && copy.variants[key]) || copy.response, now);
  return { ...opened, form: withoutKnownFields(opened.form!, values, new Set(Object.keys(values))).form };
}

// ------------------------------------------------------------------ jobs

/** A form open from its copy has no run on the server: nothing can be asked about it. */
const OFFLINE_RUN = 'offline-';
export const offlineRunId = (sendKey: string): string => `${OFFLINE_RUN}${sendKey}`;
export const isOfflineRun = (commandId: string): boolean => commandId.startsWith(OFFLINE_RUN);

/** A photo kept on this phone travels in the form's values with this mark until it goes up. */
const LOCAL = 'local:';
export const localPhotoId = (fileKey: string): string => `${LOCAL}${fileKey}`;
export const isLocalPhoto = (value: unknown): value is string => typeof value === 'string' && value.startsWith(LOCAL);

export function localPhotosOf(value: unknown): string[] {
  if (isLocalPhoto(value)) return [value];
  if (Array.isArray(value)) return value.flatMap(localPhotosOf);
  return isRecord(value) ? Object.values(value).flatMap(localPhotosOf) : [];
}
/** The same values with each local photo under the id the server gave it. */
export function withPhotoIds<T>(value: T, ids: Readonly<Record<string, string>>): T {
  if (isLocalPhoto(value)) return (ids[value] ?? value) as T;
  if (Array.isArray(value)) return value.map((one) => withPhotoIds(one, ids)) as T;
  return isRecord(value) ? (Object.fromEntries(Object.entries(value).map(([name, one]) => [name, withPhotoIds(one, ids)])) as T) : value;
}

/** What the server burns into a photo, by the file's key: its hour and place are of when it was taken. */
export type PhotoFields = Record<string, string>;
/** The server burns its own hour when none travels; a photo that may go later carries its own. */
export function datedFields(fields: PhotoFields, takenAt: string): PhotoFields {
  if (!fields.stamp || fields.takenAt) return fields;
  return fields.stamp === 'hour' ? { stamp: 'taken', takenAt } : { ...fields, takenAt };
}

export type FormSend = { scope: CommandScope; row: Pick<ShortcutRow, 'kind' | 'appId' | 'appName' | 'key' | 'name' | 'avatarUrl'>; formId: string; values: FormValues; placeValues?: ShortcutValues; /** When the person tapped the button. */ doneAt: string; photos: Record<string, PhotoFields> };
export const formSendOf = (job: FieldJob): FormSend => job.payload as FormSend;

/** `heldMs`: the open form sends it itself; the queue only takes it if that page dies. */
export function newFormJob(key: string, send: FormSend, files: FieldJobFile[], now: number, heldMs = 0): FieldJob {
  const scope = { spaceId: 'workspaceId' in send.scope ? send.scope.workspaceId : '', chatId: 'chatId' in send.scope ? send.scope.chatId : '', clientId: '', serviceId: '' };
  return { ...newFieldJob({ key, kind: 'app_form', scope, label: send.row.name, payload: send, files, now }), nextAt: now + heldMs };
}

/** «Enviar de nuevo» after a doubt: the app never takes that key again, so it is another send. */
export const renewedFormJob = (job: FieldJob, key: string, now: number): FieldJob => ({ ...newFormJob(key, formSendOf(job), job.files, now), createdAt: job.createdAt });

/** Two of the same form go in the order they were done: a mark of 7:00 never lands after the one of 13:00. */
export const formJobBlocked = (job: FieldJob, queue: readonly FieldJob[]): boolean =>
  job.kind === 'app_form' && queue.some((other) => other.key !== job.key && other.kind === 'app_form' && !other.refusal && other.createdAt < job.createdAt && formSendOf(other).formId === formSendOf(job).formId);


export type WireReply<T> = { ok: true; data: T } | { ok: false; status?: number; message?: string };
/** `answered`: the app had already taken this very send; nothing is sent again. */
export type QueuedOpen = CommandOutcome & { answered?: true };
export type FormSendWire = {
  openQueued: (job: FieldJob) => Promise<WireReply<QueuedOpen>>;
  upload: (scope: CommandScope, commandId: string, file: FieldJobFile, fields: PhotoFields) => Promise<FormPhotoUpload>;
  submit: (scope: CommandScope, commandId: string, values: FormValues, doneAt: string) => Promise<FormSubmitReply>;
};

const SERVER_DOWN = 500;
const PASSING: ReadonlySet<number> = new Set([401, 408, 410, 429]);
const MS_PER_S = 1000;
const LONGEST_WAIT_MS = 15 * 60_000;
const FIRST_WAIT_MS = 15_000;
/** Server files of a form live a day: an older upload goes again. */
const UPLOAD_LIVES_MS = 20 * 60 * 60_000;
const NOT_CONFIRMED = 'No se sabe si quedó registrado. Revísalo antes de enviarlo otra vez.';
const GENERIC = 'No se pudo registrar.';
/** Words instead of the form are often an app that is busy; with the waits between them, 4 tries are about 4 minutes. */
const TRIES_FOR_WORDS = 4;

/** Nobody answered: no network, or a wifi that does not reach the server. */
export const gotNoAnswer = (reply: { status?: number }): boolean => !reply.status;
export const willPass = (reply: { status?: number; code?: string }): boolean => reply.code === 'unavailable' || reply.code === 'rate_limited' || (reply.status ?? 0) >= SERVER_DOWN || PASSING.has(reply.status ?? 0);

const waitAfter = (job: FieldJob, seconds?: number): number => (seconds ? seconds * MS_PER_S : Math.min(LONGEST_WAIT_MS, FIRST_WAIT_MS * 2 ** job.serverAttempts));
const later = (job: FieldJob, done: Record<string, string>, seconds?: number): FieldJobVerdict => ({ outcome: 'retry', reached: true, afterMs: waitAfter(job, seconds), done });

function refusedWith(job: FieldJob, reply: { status?: number; code?: string; retryAfterS?: number; message?: string; errors?: Record<string, string> }, done: Record<string, string>): FieldJobVerdict {
  if (reply.code === 'unconfirmed') return { outcome: 'refuse', doubt: true, message: NOT_CONFIRMED, done };
  if (gotNoAnswer(reply)) return { outcome: 'retry', reached: false, done };
  if (willPass(reply)) return later(job, done, reply.retryAfterS);
  const said = [...new Set(Object.values(reply.errors ?? {}))].join(' ');
  return { outcome: 'refuse', message: said || reply.message || GENERIC, done };
}

type Uploaded = { ids: Record<string, string>; done: Record<string, string>; failed?: Extract<FormPhotoUpload, { ok: false }> };
async function uploadAll(job: FieldJob, commandId: string, wire: FormSendWire, now: () => number): Promise<Uploaded> {
  const send = formSendOf(job);
  const done: Record<string, string> = { ...job.done };
  const ids: Record<string, string> = {};
  for (const file of job.files) {
    const mark = `${commandId}/${file.key}`;
    const [known, at] = (done[mark] ?? '').split('@');
    if (known && now() - Number(at) < UPLOAD_LIVES_MS) ids[localPhotoId(file.key)] = known;
    else {
      const reply = await wire.upload(send.scope, commandId, file, send.photos[file.key] ?? {});
      if (!reply.ok) return { ids, done, failed: reply };
      done[mark] = `${reply.fileId}@${now()}`;
      ids[localPhotoId(file.key)] = reply.fileId;
    }
  }
  return { ids, done };
}

/** One try of a kept form: its run opened again with the same key, its photos, and the send. Never twice: the server keeps one run per key. */
export async function sendFormJob(job: FieldJob, wire: FormSendWire, now: () => number = Date.now): Promise<FieldJobVerdict> {
  const send = formSendOf(job);
  const opened = await wire.openQueued(job);
  if (!opened.ok) return refusedWith(job, opened, job.done);
  const { data } = opened;
  if (data.answered) return { outcome: 'done' };
  const words = data.outcome !== 'form' && job.serverAttempts < TRIES_FOR_WORDS;
  if (data.outcome === 'pending' || data.outcome === 'failed' || words) return later(job, job.done);
  if (data.outcome !== 'form' || data.response?.form?.id !== send.formId) return { outcome: 'refuse', message: data.response?.text ?? 'La app pidió otra cosa. Abre el formulario con señal.' };
  const photos = await uploadAll(job, data.commandId, wire, now);
  if (photos.failed) return refusedWith(job, photos.failed, photos.done);
  const reply = await wire.submit(send.scope, data.commandId, withPhotoIds(send.values, photos.ids), send.doneAt);
  if (!reply.ok) return refusedWith(job, reply, photos.done);
  return reply.outcome.outcome === 'pending' || reply.outcome.outcome === 'failed' ? later(job, photos.done) : { outcome: 'done' };
}

// -------------------------------------------------------------- the list

/** `stuck`: many tries and nobody refused it; `refused`: the app said why, and the same data would be refused again. */
export type FormJobRow = { key: string; title: string; when: string; state: 'waiting' | 'stuck' | 'refused' | 'doubt'; text: string };
export const FORM_JOB_TITLE: Record<FormJobRow['state'], string> = { waiting: 'Por enviar', stuck: 'No se pudo enviar', refused: 'No se registró', doubt: 'Por confirmar' };
export function formJobRows(queue: readonly FieldJob[]): FormJobRow[] {
  return queue.filter((job) => job.kind === 'app_form').map((job) => ({
    key: job.key,
    title: job.label,
    when: momentWords.format(new Date(formSendOf(job).doneAt)),
    state: job.doubt ? 'doubt' : job.refusal === FIELD_JOB_GAVE_UP ? 'stuck' : job.refusal ? 'refused' : 'waiting',
    text: job.refusal ?? 'Se envía solo al volver la señal.',
  }));
}

/** «1 registro por enviar» · «1 registro por revisar»; empty with nothing kept. */
export function formJobsLine(rows: readonly FormJobRow[]): string {
  const counted = (count: number, what: string) => (count ? [`${count} ${count === 1 ? 'registro' : 'registros'} por ${what}`] : []);
  const stuck = rows.filter((row) => row.state !== 'waiting').length;
  return [...counted(rows.length - stuck, 'enviar'), ...counted(stuck, 'revisar')].join(' · ');
}

/** Whether this copy is worth asking again with network. */
export const COPY_FRESH_MS = 6 * 60 * 60_000;
export const copyIsOld = (copy: SavedForm | null, now: number): boolean => !copy || now - copy.savedAt > COPY_FRESH_MS || copy.savedAt > now;

/** What came back from asking for several forms at once (`forms.prefetch`), each with its lists for the first answers that reload it. */
export type PreparedForm = { shortcut: string; response: CommandResponse; variants: { values: FormValues; response: CommandResponse }[] };
export function copyOfPrepared(row: Pick<ShortcutRow, 'appId' | 'appName'>, prepared: PreparedForm, before: SavedForm | null, now: number): SavedForm {
  const fields = formFields(prepared.response.form!);
  const fresh = Object.fromEntries(prepared.variants.flatMap((one) => { const key = variantKey(fields, one.values); return key ? [[key, one.response]] : []; }));
  return { savedAt: now, appId: row.appId, appName: row.appName, response: prepared.response, variants: { ...before?.variants, ...fresh } };
}
