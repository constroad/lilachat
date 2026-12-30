import { groupThousands, type WorkMap, type WorkMapFilter, type WorkMapWork } from './workMap.js';
import { layerMeasuresOf, layerScopeOf, layerUnitOf, streetLengthScopesOf, streetQuantitiesOf } from './workLayerPercent.js';
import { markLabel } from './workMapMarks.js';
import type { MapLayers } from './workMapLayers.js';

/**
 * The «Capas» card of the map as Portal's client link draws it (`LayersCard`, José 30/12): the works with
 * their metrado («Trabajos · Metrados»), the field layers, and one row per drawing type («Gibas 6»). The
 * «Capas» pill over the map shows up to three dots of the works switched on. PURE: web and APK.
 */
export const LAYER_PILL_DOTS_MAX = 3;

/** Portal's `MAP_MARK_TYPES` plurals (`src/constants/mapMarks.ts`). */
const MARK_PLURALS: Record<string, string> = {
  giba: 'Gibas',
  bache: 'Baches',
  buzon: 'Buzones',
  sumidero: 'Sumideros',
  poste: 'Postes',
  arbol: 'Árboles',
  bocacalle: 'Bocacalles',
  sardinel: 'Sardineles',
  tapa: 'Tapas',
  cono: 'Conos',
  otro: 'Otros',
};

/** The type's name for `count` drawings: singular for one, Portal's plural otherwise; an unknown type is «Otro». */
export function markPluralLabel(type: string, count: number): string {
  const known = type in MARK_PLURALS ? type : 'otro';
  return count === 1 ? markLabel(known) : MARK_PLURALS[known]!;
}

export const markTypeRowLabel = (type: string, count: number): string => `${markPluralLabel(type, count)} ${count}`;

/** The colours of the works switched on, in their order, at most three. */
export function layerPillDotsOf(works: readonly Pick<WorkMapWork, 'id' | 'color'>[], layers: MapLayers): string[] {
  return works.filter((work) => !layers.works.includes(work.id)).slice(0, LAYER_PILL_DOTS_MAX).map((work) => work.color);
}

/** What a work measures under the filter: m² when every stretch has a width, metres otherwise; empty when no street carries it. */
export function workMetradoOf(map: Pick<WorkMap, 'streets' | 'scopes' | 'progress'>, workId: string, filter: WorkMapFilter = {}): string {
  const measures = layerMeasuresOf(layerScopeOf(streetLengthScopesOf(map), filter), workId, null);
  if (!measures.length) return '';
  const { unit } = layerUnitOf(measures);
  const total = measures.reduce((sum, measure) => sum + streetQuantitiesOf(measure, unit).total, 0);
  return total > 0 ? `${groupThousands(total)} ${unit}` : '';
}
