import { MARK_ICON_TYPES, type AppForm, type FormSchema } from '@lilachat/shared';

/**
 * The plan's marks from the walk of the work (José 30/12; Portal 701d820c, `specs/CROQUIS-CAMPO.as-is.md`): the
 * engineer stands on a speed bump, a manhole or a pole and drops it there with the phone's GPS, moves a mark of
 * one point, or takes one off (logical: «Borrados» brings it back). Like the rest of the map, each opens as a form
 * with nothing to fill: the service is the door's and the rest rides as context. The phone's entry key IS the
 * mark's id at Portal, so a resend without signal never doubles it. The GPS spread stays here: Portal's schema is
 * strict and takes the point alone.
 */
const CONFIRM_ONLY: FormSchema = { type: 'object', properties: {} };
const ID_MAX = 64;
/** Portal's cap on a mark's note. */
const NOTE_MAX = 120;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES = new Set(MARK_ICON_TYPES);

type Point = { lat: number; lng: number };
export type SiteMarkFormInput =
  | { kind: 'work_mark'; type: string; point: Point; note: string | null; entryId: string }
  | { kind: 'work_mark_move'; markId: string; point: Point }
  | { kind: 'work_mark_delete'; markId: string };
export type SiteMarkFormContext = Record<string, string | Point>;

const KINDS = new Set(['work_mark', 'work_mark_move', 'work_mark_delete']);
export const isSiteMarkFormKind = (kind: unknown): boolean => typeof kind === 'string' && KINDS.has(kind);
export const isSiteMarkFormInput = (input: { kind: string }): input is SiteMarkFormInput => isSiteMarkFormKind(input.kind);

const finite = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw);
const idOf = (raw: unknown): string => (typeof raw === 'string' && raw.trim().length <= ID_MAX ? raw.trim() : '');

function pointOf(raw: unknown): Point | null {
  const point = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return finite(point.lat) && finite(point.lng) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? { lat: point.lat, lng: point.lng } : null;
}

/** undefined: sent wrong; null: no note. */
function noteOf(raw: unknown): string | null | undefined {
  if (raw === undefined) return null;
  if (typeof raw !== 'string' || raw.trim().length > NOTE_MAX) return undefined;
  return raw.trim() || null;
}

function createInputOf(raw: Record<string, unknown>): SiteMarkFormInput | null {
  const [type, point, note] = [typeof raw.type === 'string' ? raw.type : '', pointOf(raw.point), noteOf(raw.note)];
  const entryId = typeof raw.entry_id === 'string' && UUID.test(raw.entry_id) ? raw.entry_id : '';
  // «Otro» says what it is: the plan would show a grey square with no name.
  if (!TYPES.has(type) || !point || note === undefined || !entryId || (type === 'otro' && !note)) return null;
  return { kind: 'work_mark', type, point, note, entryId };
}

/** What the phone sends for one of these kinds; null when it is off the contract. */
export function siteMarkFormInputOf(raw: Record<string, unknown>): SiteMarkFormInput | null {
  if (raw.kind === 'work_mark') return createInputOf(raw);
  const markId = idOf(raw.mark_id);
  if (!markId) return null;
  if (raw.kind === 'work_mark_delete') return { kind: 'work_mark_delete', markId };
  const point = raw.kind === 'work_mark_move' ? pointOf(raw.point) : null;
  return point ? { kind: 'work_mark_move', markId, point } : null;
}

const formOf = (id: string, title: string, submitLabel: string): AppForm => ({ id, title, submitLabel, schema: CONFIRM_ONLY });

/** The form and the context Portal's tool receives; the service always comes from the door. */
export function siteMarkFormPrepared(serviceId: string, input: SiteMarkFormInput): { form: AppForm; context: SiteMarkFormContext } {
  if (input.kind === 'work_mark_delete') return { form: formOf('borrar_elemento_de_croquis', 'Quitar del plano', 'Quitar'), context: { servicioId: serviceId, elementoId: input.markId } };
  if (input.kind === 'work_mark_move') return { form: formOf('mover_elemento_de_croquis', 'Mover en el plano', 'Mover'), context: { servicioId: serviceId, elementoId: input.markId, punto: input.point } };
  return { form: formOf('crear_elemento_de_croquis', 'Marcar en el plano', 'Guardar'), context: { servicioId: serviceId, tipo: input.type, punto: input.point, ...(input.note ? { nota: input.note } : {}), entradaId: input.entryId } };
}
