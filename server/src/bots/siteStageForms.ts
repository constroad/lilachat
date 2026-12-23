import type { AppForm, FormSchema } from '@lilachat/shared';

/**
 * The stages of a work from the field (José 23/12/2026; Portal's «Etapas de la obra»): read them, fix where one
 * starts or ends with the phone's GPS (one end at a time), and mark a partida's share along it. Like the rest of
 * the map, each opens as a form with nothing to fill: the service is the door's and the rest rides as context.
 * Portal's schemas are strict, so the phone's entry key (the field queue's) stays here.
 */
const CONFIRM_ONLY: FormSchema = { type: 'object', properties: {} };
const OBJECT_ID = /^[0-9a-f]{24}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NAME_MAX = 60;
const ID_MAX = 64;
/** Portal refuses a wider GPS spread (`MAX_GPS_SPREAD_M`). */
const SPREAD_MAX_M = 500;
const PERCENT = 100;

type Point = { lat: number; lng: number; precisionM?: number };
export type SiteStageFormInput =
  | { kind: 'work_stages' }
  | { kind: 'work_stage_ends'; stageId: string | null; name: string; which: 'inicio' | 'fin'; point: Point }
  | { kind: 'work_stage_progress'; stageId: string; partidaId: string; pct: number; date: string };
export type SiteStageFormContext = Record<string, string | number | Point>;

const KINDS = new Set(['work_stages', 'work_stage_ends', 'work_stage_progress']);
export const isSiteStageFormKind = (kind: unknown): boolean => typeof kind === 'string' && KINDS.has(kind);
export const isSiteStageFormInput = (input: { kind: string }): input is SiteStageFormInput => isSiteStageFormKind(input.kind);

const finite = (raw: unknown): raw is number => typeof raw === 'number' && Number.isFinite(raw);

/** A GPS point as Portal takes it; null when it is off the map or its spread is past Portal's. */
function pointOf(raw: unknown): Point | null {
  const point = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!finite(point.lat) || !finite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return null;
  const spread = point.precision_m;
  if (spread === undefined) return { lat: point.lat, lng: point.lng };
  return finite(spread) && spread >= 0 && spread <= SPREAD_MAX_M ? { lat: point.lat, lng: point.lng, precisionM: Math.round(spread) } : null;
}

/** Exactly one end per send: the field fixes the start, walks, and fixes the end. */
function endsInputOf(raw: Record<string, unknown>): SiteStageFormInput | null {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const stageId = raw.stage_id === undefined ? null : typeof raw.stage_id === 'string' && OBJECT_ID.test(raw.stage_id) ? raw.stage_id : '';
  const sent = (['start', 'end'] as const).filter((key) => raw[key] !== undefined);
  if (!name || name.length > NAME_MAX || stageId === '' || sent.length !== 1) return null;
  const point = pointOf(raw[sent[0]!]);
  return point ? { kind: 'work_stage_ends', stageId, name, which: sent[0] === 'start' ? 'inicio' : 'fin', point } : null;
}

function progressInputOf(raw: Record<string, unknown>): SiteStageFormInput | null {
  const stageId = typeof raw.stage_id === 'string' && OBJECT_ID.test(raw.stage_id) ? raw.stage_id : '';
  const partidaId = typeof raw.partida_id === 'string' && raw.partida_id.trim().length <= ID_MAX ? raw.partida_id.trim() : '';
  const pct = finite(raw.pct) && raw.pct > 0 && raw.pct <= PERCENT ? raw.pct : null;
  const date = typeof raw.date === 'string' && DAY.test(raw.date) ? raw.date : '';
  return stageId && partidaId && pct !== null && date ? { kind: 'work_stage_progress', stageId, partidaId, pct, date } : null;
}

/** What the phone sends for one of these kinds; null when it is off the contract. */
export function siteStageFormInputOf(raw: Record<string, unknown>): SiteStageFormInput | null {
  if (raw.kind === 'work_stages') return { kind: 'work_stages' };
  if (raw.kind === 'work_stage_ends') return endsInputOf(raw);
  if (raw.kind === 'work_stage_progress') return progressInputOf(raw);
  return null;
}

const formOf = (id: string, title: string, submitLabel: string): AppForm => ({ id, title, submitLabel, schema: CONFIRM_ONLY });

/** The form and the context Portal's tool receives; the service always comes from the door. */
export function siteStageFormPrepared(serviceId: string, input: SiteStageFormInput): { form: AppForm; context: SiteStageFormContext } {
  if (input.kind === 'work_stages') return { form: formOf('etapas_de_obra', 'Etapas de la obra', 'Ver'), context: { servicioId: serviceId } };
  if (input.kind === 'work_stage_progress') {
    return { form: formOf('marcar_avance_de_etapa', 'Marcar avance', 'Guardar'), context: { servicioId: serviceId, etapaId: input.stageId, partidaId: input.partidaId, porcentaje: input.pct, fecha: input.date } };
  }
  const stage: SiteStageFormContext = input.stageId ? { etapaId: input.stageId } : { nombre: input.name };
  return { form: formOf('fijar_extremos_de_etapa', input.which === 'inicio' ? 'Fijar el inicio' : 'Fijar el fin', 'Fijar'), context: { servicioId: serviceId, ...stage, [input.which]: input.point } };
}
