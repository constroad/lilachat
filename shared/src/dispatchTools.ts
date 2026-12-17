import { driveUploadOf, type DriveUpload } from './driveUpload.js';
import { dispatchFileOf, missingFieldsOf, plantDispatchOf, type DispatchFile, type MissingField, type PlantDispatch } from './plantDispatch.js';

/** Portal's fifteen tools for the plant's dispatches (spec §3.2), called through our server: the phone never holds agentes' address or a token. */
export const DISPATCH_READS = ['cola_de_despachos', 'opciones_de_despacho', 'fotos_de_laboratorio', 'aditivo_de_tanque'] as const;
export const DISPATCH_WRITES = ['iniciar_despacho', 'preparar_despacho', 'registrar_unidad_de_emergencia', 'subir_evidencia_de_despacho', 'terminar_despacho', 'cancelar_despacho', 'subir_foto_de_laboratorio', 'cambiar_archivo_de_despacho', 'produccion_de_planta', 'avisar_aditivo_de_tanque', 'cerrar_informe_de_planta'] as const;
export type DispatchTool = (typeof DISPATCH_READS)[number] | (typeof DISPATCH_WRITES)[number];

const isOneOf = (tools: readonly string[], name: unknown): boolean => typeof name === 'string' && tools.includes(name);
export const isDispatchWrite = (name: unknown): boolean => isOneOf(DISPATCH_WRITES, name);
export const isDispatchTool = (name: unknown): name is DispatchTool => isOneOf(DISPATCH_READS, name) || isDispatchWrite(name);

export const dispatchDoorPath = (spaceId: string, chatId?: string): string => `/workspaces/${spaceId}/dispatch/door${chatId ? `?chat_id=${encodeURIComponent(chatId)}` : ''}`;
export const dispatchToolsPath = (spaceId: string): string => `/workspaces/${spaceId}/dispatch/tools`;

/**
 * What the screen does after a refusal:
 * `same`: nobody knows yet if it was saved; the SAME request goes again and never doubles.
 * `new`: it was not saved; corrected, it goes with a new id.
 * `read`: the queue is read before anything else, because it may have been saved.
 * `stop`: nothing to repeat here.
 */
export type AfterRefusal = 'same' | 'new' | 'read' | 'stop';
export type DispatchFailure = { ok: false; code: string; message: string; field?: string; missing?: MissingField[]; next: AfterRefusal; /** Wait this long before sending it again. */ retryAfterS?: number };
export type DispatchAnswer<T> = { ok: true; value: T; code?: string } | { ok: true; repeated: true } | DispatchFailure;

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const UNREADABLE = 'No pudimos leer la respuesta. Actualiza la cola.';
const CHECKING = 'Todavía no sabemos si se guardó. Lo estamos comprobando.';
type Rule = { next: AfterRefusal; /** In place of what came, when that is for a programmer or does not say what to do. */ message?: string };
const RULES: Record<string, Rule> = {
  dispatch_access_required: { next: 'stop', message: 'Ya no tienes acceso a Despachos aquí. Pídeselo a un admin del espacio.' },
  not_found: { next: 'stop' },
  incognito: { next: 'stop' },
  tool_unavailable: { next: 'stop', message: 'Esta acción todavía no está disponible.' },
  submit_in_progress: { next: 'same', message: 'Se está guardando. Espera un momento.' },
  product_failed: { next: 'same', message: CHECKING },
  no_answer: { next: 'same', message: CHECKING },
  rate_limited: { next: 'same', message: 'Vas muy rápido. Seguimos en unos segundos.' },
  unfinished: { next: 'read', message: 'No sabemos si se guardó. Revisa cómo quedó antes de repetir.' },
  request_id_reused: { next: 'read', message: 'Los datos cambiaron mientras se enviaban. Revisa cómo quedó.' },
  already_refused: { next: 'new' },
  'invalid-input': { next: 'new', message: 'Hay un dato que no es válido. Revísalo.' },
  invalid_arguments: { next: 'new', message: 'Hay un dato que no es válido. Revísalo.' },
  // Portal's: somebody else moved the unit, so what is on the screen is old.
  ya_despachado: { next: 'read' },
  sin_iniciar: { next: 'read' },
  en_curso: { next: 'read' },
  no_existe: { next: 'read' },
  sin_permiso: { next: 'stop' },
  sin_nombre: { next: 'stop' },
  ultima_evidencia: { next: 'stop' },
  // Nobody to tell: the dispatch itself goes on (José's test company has no plant group, 16/12).
  sin_grupo: { next: 'stop', message: 'Esta empresa no tiene un grupo de planta, así que no hay a quién avisar. Puedes seguir despachando.' },
  sin_informe: { next: 'stop', message: 'Este pedido no tiene un informe de planta que cerrar. Puedes omitirlo.' },
};
const REFUSED: Rule = { next: 'new' };
const DEFAULT_MESSAGE = 'No se guardó. Intenta de nuevo.';

export function dispatchFailureOf(code: string, came: Raw = {}): DispatchFailure {
  const rule = RULES[code] ?? REFUSED;
  const missing = missingFieldsOf(came.falta);
  const wait = came.retry_after_s;
  return {
    ok: false, code, next: rule.next, message: rule.message ?? (text(came.message) || DEFAULT_MESSAGE),
    ...(text(came.campo) ? { field: text(came.campo) } : {}), ...(missing.length ? { missing } : {}),
    ...(typeof wait === 'number' && wait > 0 ? { retryAfterS: Math.ceil(wait) } : {}),
  };
}

const OWN_REFUSALS: Record<number, string> = { 400: 'invalid-input', 403: 'incognito', 404: 'not_found' };
/** Our server said no before asking anybody, with a status instead of a 200; null for anything else, which is no answer. */
export function ownRefusalOf(status: number | undefined, message: string | undefined): { error: string; code: string; message: string } | null {
  const code = status === undefined ? undefined : OWN_REFUSALS[status];
  return code ? { error: code, code, message: message ?? '' } : null;
}

/** The server's answer as the screens use it. `repeated`: it was already saved and comes without its row, so the queue is read. */
export function dispatchAnswerOf<T>(body: unknown, read: (data: unknown) => T | null): DispatchAnswer<T> {
  const came = record(body);
  const refusal = text(came.code) || text(came.error);
  if (text(came.error)) return dispatchFailureOf(refusal, came);
  if (came.repeated === true) return { ok: true, repeated: true };
  const value = read(came.data);
  return value === null ? { ok: false, code: 'unreadable', message: UNREADABLE, next: 'read' } : { ok: true, value, ...(text(came.code) ? { code: text(came.code) } : {}) };
}

const RETRIES_MAX = 4;
const DEFAULT_WAIT_S = 3;
const MS = 1000;
/** Before sending the same request again by itself; null: enough, the person decides (with the same id). A write may go on up to 15 s after a cut. */
export const resendWaitMs = (failure: DispatchFailure, tries: number): number | null => (failure.next !== 'same' || tries >= RETRIES_MAX ? null : (failure.retryAfterS ?? DEFAULT_WAIT_S * tries) * MS);

/** `{ despacho }`: what every write on a dispatch answers. */
export const writtenDispatchOf = (data: unknown): PlantDispatch | null => plantDispatchOf(record(data).despacho);
/** `{ upload }`: the signed permission to add one photo or video, and only that. */
export const dispatchUploadOf = (data: unknown): DriveUpload | null => driveUploadOf(record(data).upload);
export const changedFileOf = (data: unknown): DispatchFile | null => dispatchFileOf(record(data).archivo);
