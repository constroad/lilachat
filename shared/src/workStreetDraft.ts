import type { StreetEditing } from './streetEdit.js';
import type { StreetPick } from '@constroad/shared/obra';
import { lineLengthM, sliceLine, type WorkMapLine, type WorkMapPoint } from './workMap.js';
import type { DischargePin } from './workMapProgress.js';
import { FORMS_LEVEL } from './appForms.js';
import { sendMapTool, type WorkProgressDeps, type WorkProgressResult } from './workProgressSend.js';
import type { WorkScopeRequest } from './workScopeDraft.js';

/**
 * Drawing a street of the work (design o-02, José 07/11: everyone draws and updates). The person
 * taps the start, the bends and the end on the map; Portal measures it again when it saves.
 * PURE: the APK and the web draw from here and send `workStreetRequest`.
 */
/** `street`: tap a street of the map, then where the work starts and ends on it (audit 07/11); `gps`: walk it (o-13); `hand`: tap every bend. */
export type DrawMode = 'street' | 'gps' | 'hand';
/** `reversed`: the person marked the start further along the map's road than the end; the line is turned so 0+000 is their start. */
/** `stageId`: the stage chosen with the street (o-02); it rides on a stretch over the whole street. */
/** `lengthM`: a length the person typed; it wins over the line's (José 27/11). */
export type StreetDraft = { name: string; points: WorkMapPoint[]; widthM: number | null; lengthM?: number | null; mode: DrawMode; pick: StreetPick | null; reversed?: boolean; stageId?: string; /** «Editar» a saved tramo (José 30/12): what it was, so only the changes go. */ editing?: StreetEditing };

export const STREET_POINTS_MAX = 500;
export const STREET_NAME_MAX = 80;
export const STREET_WIDTH_MAX_M = 60;
/** Portal's `guardar_calle_de_obra` takes `largoM` up to 20 km. */
export const STREET_LENGTH_MAX_M = 20_000;
export const EMPTY_STREET: StreetDraft = { name: '', points: [], widthM: null, mode: 'street', pick: null };

export const DRAFT_NEEDS_POINTS = 'Toca el inicio y el fin de la calle en el mapa.';
export const DRAFT_NEEDS_STREET = 'Toca en el mapa la calle donde vas a trabajar.';
export const DRAFT_NEEDS_NAME = 'Ponle nombre a la calle.';
export const DRAFT_NAME_TOO_LONG = `El nombre lleva hasta ${STREET_NAME_MAX} letras.`;
export const DRAFT_BAD_WIDTH = `El ancho va de 0,1 a ${STREET_WIDTH_MAX_M} m.`;
export const DRAFT_BAD_LENGTH = 'El largo va de 0,1 m a 20 km. Déjalo vacío para usar el del trazo.';

/** A tap adds a bend; past the limit the line stays as it is. */
export const addStreetPoint = (draft: StreetDraft, point: WorkMapPoint): StreetDraft =>
  draft.points.length >= STREET_POINTS_MAX ? draft : { ...draft, points: [...draft.points, { lat: point.lat, lng: point.lng }] };

/** «Deshacer» takes back the last tap. */
export const undoStreetPoint = (draft: StreetDraft): StreetDraft => ({ ...draft, points: draft.points.slice(0, -1) });

/** Whole meters, following the bends: what the person reads while drawing. */
export const streetDraftLengthM = (draft: Pick<StreetDraft, 'points'>): number => (draft.points.length < 2 ? 0 : Math.round(lineLengthM(draft.points)));

/** The length that counts for the area: the typed one, else the line's. */
export const streetDraftWorkLengthM = (draft: Pick<StreetDraft, 'points' | 'lengthM'>): number => (draft.lengthM != null ? draft.lengthM : streetDraftLengthM(draft));

/** What stops «Guardar calle», in the order the person meets it on the screen. */
export function streetDraftProblem(draft: StreetDraft): string | null {
  if (draft.points.length < 2) return draft.mode === 'street' ? DRAFT_NEEDS_STREET : DRAFT_NEEDS_POINTS;
  const name = draft.name.trim();
  if (!name) return DRAFT_NEEDS_NAME;
  if (name.length > STREET_NAME_MAX) return DRAFT_NAME_TOO_LONG;
  if (draft.widthM !== null && !(draft.widthM > 0 && draft.widthM <= STREET_WIDTH_MAX_M)) return DRAFT_BAD_WIDTH;
  if (draft.lengthM != null && !(draft.lengthM > 0 && draft.lengthM <= STREET_LENGTH_MAX_M)) return DRAFT_BAD_LENGTH;
  return null;
}

/** The line being drawn: MapLibre paints a hex, not a CSS variable. */
export const WORK_MAP_DRAFT_COLOR = '#7c3aed';

/** Each tap as a numbered pin, the first one the start (design o-02). */
export function streetDraftPins(draft: Pick<StreetDraft, 'points'> & { mode?: DrawMode; pick?: StreetDraft['pick'] }): DischargePin[] {
  const pin = (point: WorkMapPoint, index: number): DischargePin => ({ id: `trazo-${index + 1}`, label: String(index + 1), lat: point.lat, lng: point.lng, outside: false });
  /** Start tapped, end not yet: the line is still the whole road, so the mark goes where the finger was (audit 08/11 item 11). */
  const start = draft.mode === 'street' && draft.pick && draft.pick.fromM !== null && draft.pick.toM === null ? sliceLine(draft.pick.axis, 0, draft.pick.fromM).at(-1) : undefined;
  if (start) return [pin(start, 0)];
  /** A picked street follows the road's every bend: only its start and its end are the person's (audit 07/11). */
  const ends = draft.mode !== 'hand' && draft.mode !== undefined && draft.points.length > 2 ? [...draft.points.slice(0, 1), ...draft.points.slice(-1)] : draft.points;
  return ends.map(pin);
}

/** The line once there are a start and an end. */
export const streetDraftLines = (draft: Pick<StreetDraft, 'points'>): WorkMapLine[] =>
  draft.points.length < 2 ? [] : [{ streetId: 'trazo', color: WORK_MAP_DRAFT_COLOR, coordinates: draft.points.map((point) => [point.lng, point.lat] as [number, number]) }];

export type WorkStreetRequest = { kind: 'work_street'; name: string; line: WorkMapPoint[]; width_m?: number; length_m?: number; entry_id: string; forms: number };

export const STREET_SAVED = 'Calle guardada. Ya aparece en el mapa.';
export const STREET_FAILED = 'No se pudo guardar la calle. Revisa tu señal y vuelve a guardar.';

/** The same `entry_id` on a resend: Portal answers what it answered the first time, so a lost answer never draws the street twice. */
export const workStreetRequest = (draft: StreetDraft, entryId: string): WorkStreetRequest => ({
  kind: 'work_street',
  name: draft.name.trim(),
  line: draft.points.map(({ lat, lng }) => ({ lat, lng })),
  ...(draft.widthM !== null ? { width_m: draft.widthM } : {}),
  ...(draft.lengthM != null ? { length_m: draft.lengthM } : {}),
  entry_id: entryId,
  forms: FORMS_LEVEL,
});

/** The street lives in the context the server put together; the form only confirms it. */
export const sendWorkStreet = (deps: WorkProgressDeps): Promise<WorkProgressResult> => sendMapTool(deps, {}, { sent: STREET_SAVED, failed: STREET_FAILED });

export const STREET_STAGE_FAILED = 'La calle se guardó, pero no se pudo ponerle la etapa. Ponla desde «Ver tramos».';

const savedStreetOf = (data: Record<string, unknown> | undefined): { id: string; lengthM: number } | null => {
  const id = data?.calleId;
  const lengthM = data?.largoM;
  return typeof id === 'string' && typeof lengthM === 'number' && lengthM > 0 ? { id, lengthM } : null;
};

/** The street first; with a stage, a stretch over the whole street carries it (Portal keeps stages on stretches). */
export async function saveStreetWithStage(save: () => Promise<WorkProgressResult>, saveScope: (request: WorkScopeRequest) => Promise<WorkProgressResult>, stageId: string | undefined, entryId: string): Promise<WorkProgressResult> {
  const saved = await save();
  if (!saved.ok || !stageId) return saved;
  const street = savedStreetOf(saved.data);
  if (!street) return { ok: true, message: STREET_STAGE_FAILED };
  const request: WorkScopeRequest = { kind: 'work_scope', street_id: street.id, from_m: 0, to_m: street.lengthM, tag_ids: [], partida_ids: [], stage_id: stageId, entry_id: `${entryId}-etapa`, forms: FORMS_LEVEL };
  const staged = await saveScope(request);
  return { ok: true, message: staged.ok ? saved.message : STREET_STAGE_FAILED };
}
