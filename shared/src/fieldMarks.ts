import { FORMS_LEVEL } from './appForms.js';
import { markColor, markLabel, type WorkMapMark } from './workMapMarks.js';
import { sendMapTool, type WorkProgressDeps, type WorkProgressResult } from './workProgressSend.js';

/**
 * «Marcar aquí» on the walk of the work (José 30/12, prototype «Mapa: Avance y Campo»: what she finds while walking,
 * a speed bump, a manhole, a pole, a side street, goes on the plan where she stands). The engineer
 * stands on the thing, picks what it is, and the phone sends the GPS point to Portal's
 * `crear_elemento_de_croquis` (Portal 701d820c, `specs/CROQUIS-CAMPO.as-is.md`). The phone's entry key IS the
 * mark's id at Portal, so a resend without signal never doubles it. Moving and deleting a mark of one point use
 * `mover_elemento_de_croquis` and `borrar_elemento_de_croquis` (logical, restored from «Borrados»). PURE.
 */
export type MarkFix = { lat: number; lng: number; /** The GPS spread in meters; null when the phone did not say. */ accuracyM: number | null };
type WirePoint = { lat: number; lng: number; precision_m?: number };
export type WorkMarkRequest = { kind: 'work_mark'; type: string; point: WirePoint; note?: string; entry_id: string; forms: number };
export type WorkMarkMoveRequest = { kind: 'work_mark_move'; mark_id: string; point: WirePoint; forms: number };
export type WorkMarkDeleteRequest = { kind: 'work_mark_delete'; mark_id: string; forms: number };
export type WorkMarkWrite = WorkMarkRequest | WorkMarkMoveRequest | WorkMarkDeleteRequest;

/** Portal's note cap on a mark. */
export const FIELD_MARK_NOTE_MAX = 120;
/** Past this spread the point may land on the next street: wait for a better fix. */
const FIX_SPREAD_MAX_M = 50;

/** What a road shows first on a walk; the rest of Portal's types after, «Otro» last. */
const ORDER = ['giba', 'buzon', 'poste', 'bocacalle', 'sardinel', 'bache', 'tapa', 'sumidero', 'arbol', 'cono', 'otro'] as const;
export const FIELD_MARK_TYPES: ReadonlyArray<{ id: string; label: string; color: string }> = ORDER.map((id) => ({ id, label: markLabel(id), color: markColor(id) }));

export const FIELD_MARK_TEXTS = {
  /** The button over the walk's map. */
  markHere: 'Marcar aquí',
  title: '¿Qué hay aquí?',
  notePlaceholder: 'Nota (opcional)',
  noteForOther: 'Qué es (obligatorio en «Otro»)',
  save: 'Guardar aquí',
  noFix: 'Esperando el GPS…',
  weakFix: (spreadM: number) => `El GPS está a ±${Math.round(spreadM)} m. Espera unos segundos a cielo abierto.`,
  otherNeedsNote: 'Escribe qué es en la nota.',
  saved: (label: string) => `${label} marcada en el plano.`,
  queued: (label: string) => `${label} guardada en el teléfono. Sale sola apenas haya señal.`,
  sendFailed: 'Portal no aceptó la marca.',
  where: (spreadM: number | null) => (spreadM === null ? 'Tu ubicación actual' : `Tu ubicación actual · GPS ±${Math.round(spreadM)} m`),
} as const;

const wirePointOf = (fix: MarkFix): WirePoint => ({ lat: fix.lat, lng: fix.lng, ...(fix.accuracyM !== null ? { precision_m: Math.round(fix.accuracyM) } : {}) });
const noteOf = (raw: string): string => raw.trim().slice(0, FIELD_MARK_NOTE_MAX);

/** Why the mark cannot be saved yet; null when it can. */
export function fieldMarkProblem(type: string, fix: MarkFix | null, note: string): string | null {
  if (!fix) return FIELD_MARK_TEXTS.noFix;
  if (fix.accuracyM !== null && fix.accuracyM > FIX_SPREAD_MAX_M) return FIELD_MARK_TEXTS.weakFix(fix.accuracyM);
  return type === 'otro' && !noteOf(note) ? FIELD_MARK_TEXTS.otherNeedsNote : null;
}

export function fieldMarkRequest(type: string, fix: MarkFix, note: string, entryId: string): WorkMarkRequest {
  const trimmed = noteOf(note);
  return { kind: 'work_mark', type, point: wirePointOf(fix), ...(trimmed ? { note: trimmed } : {}), entry_id: entryId, forms: FORMS_LEVEL };
}

export const markMoveRequest = (markId: string, fix: MarkFix): WorkMarkMoveRequest => ({ kind: 'work_mark_move', mark_id: markId, point: wirePointOf(fix), forms: FORMS_LEVEL });
export const markDeleteRequest = (markId: string): WorkMarkDeleteRequest => ({ kind: 'work_mark_delete', mark_id: markId, forms: FORMS_LEVEL });

const objectOf = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {});
const isMarkWrite = (raw: unknown): raw is WorkMarkWrite => {
  const kind = objectOf(raw).kind;
  return kind === 'work_mark' || kind === 'work_mark_move' || kind === 'work_mark_delete';
};

/** The mark writes among a queue's payloads (`{ request }`). */
export const fieldMarkWritesOf = (payloads: readonly unknown[]): WorkMarkWrite[] => payloads.flatMap((payload) => {
  const request = objectOf(payload).request;
  return isMarkWrite(request) ? [request] : [];
});

const symbolAt = (point: WirePoint): WorkMapMark['shape'] => ({ kind: 'symbol', at: { lat: point.lat, lng: point.lng } });

function applied(marks: WorkMapMark[], write: WorkMarkWrite): WorkMapMark[] {
  if (write.kind === 'work_mark_delete') return marks.filter((mark) => mark.id !== write.mark_id);
  if (write.kind === 'work_mark_move') return marks.map((mark) => (mark.id === write.mark_id && mark.shape.kind === 'symbol' ? { ...mark, shape: symbolAt(write.point) } : mark));
  if (marks.some((mark) => mark.id === write.entry_id)) return marks;
  return [...marks, { id: write.entry_id, type: write.type, ...(write.note ? { note: write.note } : {}), shape: symbolAt(write.point) }];
}

/** The plan's marks as they will be once the writes waiting on the phone land, in the order they were made. */
export const withQueuedMarks = (marks: readonly WorkMapMark[], writes: readonly WorkMarkWrite[]): WorkMapMark[] => writes.reduce(applied, [...marks]);

/** The queue's line for a mark write. */
export const fieldMarkLabel = (write: WorkMarkWrite): string =>
  write.kind === 'work_mark' ? `${markLabel(write.type)} · recorrido` : write.kind === 'work_mark_move' ? 'Mover marca' : 'Quitar marca';

export const sendFieldMark = (deps: WorkProgressDeps): Promise<WorkProgressResult> => sendMapTool(deps, {}, { sent: '', failed: FIELD_MARK_TEXTS.sendFailed });
