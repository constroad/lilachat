import type { ByApproveList } from './workByApprove.js';
import type { WorkMap, WorkMapFilter } from './workMap.js';
import { layerSummaryOf } from './workLayerSummary.js';

/**
 * The card under the map (José 30/12, prototype «Mapa: Avance y Campo»: switching between works through a
 * «Cambiar» button was not intuitive): one card per work, slid sideways on a phone and listed on a wide screen;
 * the one in sight paints the map. PURE: the APK and the web draw what this decides.
 */
export type WorkCard = { workId: string; name: string; color: string; headline: string; percentText: string; donePct: number; selected: boolean };

/** The card's two actions of the day; «⋯» no longer repeats «Registrar avance». */
/** «Recorrer obra» (José 30/12: «modo campo» did not say it is the Google Earth-like walk of the work). */
export const CARD_ACTIONS = { field: 'Recorrer obra', record: 'Registrar avance' } as const;

/** One card per work that has streets on the map (a work with none, like «Movilización», has nothing to paint). */
export function workCarouselOf(map: Pick<WorkMap, 'streets' | 'scopes' | 'progress' | 'works'>, list: ByApproveList | null, workId: string | null, filter: WorkMapFilter = {}): WorkCard[] {
  return map.works.flatMap((work) => {
    const summary = layerSummaryOf(map, work.id, list, filter);
    if (!summary?.streets.length) return [];
    return [{ workId: work.id, name: work.name, color: work.color, headline: summary.headline, percentText: summary.percentText, donePct: summary.donePct, selected: work.id === workId }];
  });
}

/** «Trabajo 1 de 2 · desliza para cambiar» on a phone; the wide list says it is tapped. */
export function carouselHeader(index: number, count: number, wide: boolean): string {
  if (count < 2) return 'Avance del trabajo';
  return wide ? 'Avance por trabajo · toca uno' : `Trabajo ${index + 1} de ${count} · desliza para cambiar`;
}

/** The work one arrow away, or null at the ends. */
export function carouselNext(cards: readonly WorkCard[], workId: string | null, step: 1 | -1): string | null {
  const index = cards.findIndex((card) => card.workId === workId);
  return cards[index + step]?.workId ?? null;
}
