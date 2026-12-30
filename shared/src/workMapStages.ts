import { projectOntoLine, type WorkMap, type WorkMapFilter, type WorkMapStreet } from './workMap.js';
import type { WorkMapObservation } from './workMapObservations.js';

/**
 * The stage and tramo pickers over the map, as Portal's client link has them (José 30/12: stage filters and
 * tramo selects, like the service report; Portal `MapStageChips`, `MapTramoSelect`, `useStageTramoPick`,
 * `tramosOf` in `stageProgress.ts`). Tramos are not stored: one per street among the stage's stretches.
 * Picking a stage, then a tramo, cuts the streets, the observations and the pins. PURE: web and APK.
 */
export type WorkMapTramo = { id: string; name: string; fromM: number; toM: number; lengthM: number };
export type MapPickerOption = { id: string; label: string; selected: boolean };

export const ALL_STAGES = 'Todas';
export const ALL_TRAMOS = 'Todos los tramos';
const UNNAMED_STREET = 'Calle sin nombre';
/** Portal shows the chips with 2 stages or more, and the select with 2 tramos or more. */
const MIN_PICKER_OPTIONS = 2;
/** A photo or a unit this close to a shown street stays on the map when a stage or tramo is picked. */
export const STAGE_PIN_REACH_M = 60;

type StageMap = Pick<WorkMap, 'streets' | 'scopes'>;

/** One tramo per street of the stage (every stage without one): from its first metre to its last, its stretches added up. */
export function tramosOf(map: StageMap, stageId?: string): WorkMapTramo[] {
  const scopes = map.scopes.filter((scope) => !stageId || scope.stageId === stageId);
  return map.streets.flatMap((street) => {
    const own = scopes.filter((scope) => scope.streetId === street.id);
    if (!own.length) return [];
    const fromM = Math.min(...own.map((scope) => scope.fromM));
    const toM = Math.max(...own.map((scope) => scope.toM));
    const lengthM = own.reduce((sum, scope) => sum + Math.max(0, scope.toM - scope.fromM), 0);
    return [{ id: street.id, name: street.name.trim() || UNNAMED_STREET, fromM, toM, lengthM }];
  });
}

/** «Todas» and each stage, only with two or more stages. */
export function stageChipsOf(map: Pick<WorkMap, 'stages'>, filter: WorkMapFilter): MapPickerOption[] {
  if (map.stages.length < MIN_PICKER_OPTIONS) return [];
  const picked = filter.stageId ?? '';
  return [{ id: '', label: ALL_STAGES, selected: picked === '' }, ...map.stages.map((stage) => ({ id: stage.id, label: stage.name, selected: picked === stage.id }))];
}

/** The stage the tramos come from: the picked one, or the only one the work has. */
export function focusStageOf(map: Pick<WorkMap, 'stages'>, filter: WorkMapFilter): string | undefined {
  if (filter.stageId) return filter.stageId;
  return map.stages.length === 1 ? map.stages[0]?.id : undefined;
}

/** «Todos los tramos» and each tramo of the stage in focus, only with two tramos or more. */
export function tramoChoicesOf(map: Pick<WorkMap, 'streets' | 'scopes' | 'stages'>, filter: WorkMapFilter): MapPickerOption[] {
  const stageId = focusStageOf(map, filter);
  if (!stageId) return [];
  const tramos = tramosOf(map, stageId);
  if (tramos.length < MIN_PICKER_OPTIONS) return [];
  const picked = filter.tramoId ?? '';
  return [{ id: '', label: ALL_TRAMOS, selected: picked === '' }, ...tramos.map((tramo) => ({ id: tramo.id, label: tramo.name, selected: picked === tramo.id }))];
}

/** Portal's `MapStageEmptyNote`: a picked stage that has no stretch drawn yet. */
export function stageEmptyNoteOf(map: Pick<WorkMap, 'streets' | 'scopes' | 'stages'>, filter: WorkMapFilter): string | null {
  const stage = map.stages.find((one) => one.id === filter.stageId);
  return stage && !tramosOf(map, stage.id).length ? `${stage.name} aún sin tramos en el mapa` : null;
}

/** The streets a stage, then a tramo, leave on the map; null when neither is picked (nothing is cut). */
export function shownStreetsOf(map: StageMap, filter: WorkMapFilter): WorkMapStreet[] | null {
  if (!filter.stageId && !filter.tramoId) return null;
  const ids = new Set(map.scopes.filter((scope) => (!filter.stageId || scope.stageId === filter.stageId) && (!filter.tramoId || scope.streetId === filter.tramoId)).map((scope) => scope.streetId));
  return map.streets.filter((street) => ids.has(street.id));
}

/** An observation on a street that is not shown leaves; one with no street (a point of the work) stays. */
export function observationsOfShown<T extends Pick<WorkMapObservation, 'streetId'>>(observations: readonly T[], shown: readonly WorkMapStreet[] | null): readonly T[] {
  if (!shown) return observations;
  const ids = new Set(shown.map((street) => street.id));
  return observations.filter((one) => !one.streetId || ids.has(one.streetId));
}

const isNear = (point: { lat: number; lng: number }, streets: readonly WorkMapStreet[], reachM: number) =>
  streets.some((street) => {
    const foot = street.line.length >= 2 ? projectOntoLine(street.line, point) : null;
    return foot !== null && foot.distanceM <= reachM;
  });

/** Photos and units near a shown street; all of them when nothing is cut. */
export function pinsNearStreets<T extends { lat: number; lng: number }>(pins: readonly T[], shown: readonly WorkMapStreet[] | null, reachM = STAGE_PIN_REACH_M): readonly T[] {
  if (!shown) return pins;
  return pins.filter((pin) => isNear(pin, shown, reachM));
}
