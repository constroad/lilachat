import { FORMS_LEVEL } from './appForms.js';
import type { WorkMap, WorkMapPoint, WorkMapStreet } from './workMap.js';
import { STREET_FAILED, streetDraftProblem, workStreetRequest, type StreetDraft, type WorkStreetRequest } from './workStreetDraft.js';
import { sendMapTool, type WorkProgressDeps, type WorkProgressResult } from './workProgressSend.js';

/**
 * «Editar» a tramo from the map (José 30/12, prototype «Mapa: Avance y Campo»: renaming a stage, and the same for
 * a tramo): the street opens as it is, by hand so both ends drag, and only what changed
 * goes to Portal's `guardar_calle_de_obra` with its `calleId` (the server already takes `street_id`, a partial edit).
 * PURE: the APK and the web use it.
 */
export type StreetEditing = { streetId: string; name: string; line: WorkMapPoint[]; widthM: number | null };
export type WorkStreetEditRequest = { kind: 'work_street'; street_id: string; name?: string; line?: WorkMapPoint[]; width_m?: number; forms: number };

export const TRAMO_TEXTS = {
  edit: 'Editar',
  add: 'Nuevo tramo',
  addStage: 'Etapa',
  editTitle: (name: string) => `Editar ${name}`,
  save: 'Guardar tramo',
  saved: 'Tramo actualizado. Ya se ve así en el mapa.',
  nothingChanged: 'No cambiaste nada del tramo.',
} as const;

const copyLine = (line: readonly WorkMapPoint[]) => line.map(({ lat, lng }) => ({ lat, lng }));
const sameLine = (a: readonly WorkMapPoint[], b: readonly WorkMapPoint[]) => a.length === b.length && a.every((point, index) => point.lat === b[index]!.lat && point.lng === b[index]!.lng);

/** The tramo as it is, by hand: its ends drag, a tap adds a bend at the end. */
export function streetDraftOf(street: Pick<WorkMapStreet, 'id' | 'name' | 'line' | 'widthM'>, map?: Pick<WorkMap, 'scopes'> | null): StreetDraft {
  const widthM = street.widthM ?? null;
  // Its stage shows as it is (APK E2E 30/12: «Editar Tramo 2» said «Sin etapa» for a tramo of Etapa 1).
  const stageId = map?.scopes.find((scope) => scope.streetId === street.id && scope.stageId)?.stageId;
  return { name: street.name, points: copyLine(street.line), widthM, mode: 'hand', pick: null, ...(stageId ? { stageId } : {}), editing: { streetId: street.id, name: street.name, line: copyLine(street.line), widthM } };
}

type Changes = { name?: string; line?: WorkMapPoint[]; width_m?: number };

function changesOf(draft: StreetDraft, editing: StreetEditing): Changes {
  const name = draft.name.trim();
  return {
    ...(name !== editing.name.trim() ? { name } : {}),
    ...(!sameLine(draft.points, editing.line) ? { line: copyLine(draft.points) } : {}),
    ...(draft.widthM !== null && draft.widthM !== editing.widthM ? { width_m: draft.widthM } : {}),
  };
}

/** Why «Guardar tramo» cannot go yet: the usual checks, then «nothing changed». */
export function streetEditProblem(draft: StreetDraft): string | null {
  const problem = streetDraftProblem(draft);
  if (problem || !draft.editing) return problem;
  return Object.keys(changesOf(draft, draft.editing)).length ? null : TRAMO_TEXTS.nothingChanged;
}

/** A tramo being edited sends its id and what changed; one being drawn goes as a new street with its entry key. */
export function streetRequestOf(draft: StreetDraft, entryId: string): WorkStreetRequest | WorkStreetEditRequest {
  if (!draft.editing) return workStreetRequest(draft, entryId);
  return { kind: 'work_street', street_id: draft.editing.streetId, ...changesOf(draft, draft.editing), forms: FORMS_LEVEL };
}

/** Portal's answer to an edit reads as ours: the tramo, not a new street. */
export const sendStreetEdit = (deps: WorkProgressDeps): Promise<WorkProgressResult> => sendMapTool(deps, {}, { sent: TRAMO_TEXTS.saved, failed: STREET_FAILED });
