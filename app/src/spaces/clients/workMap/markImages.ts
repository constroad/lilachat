import { markIconId } from '@lilachat/shared';

/** The elements' glyphs (`scripts/mark-glyphs.mts` makes them from Portal's paths), named as `markIconId` says. */
export const MARK_IMAGES = {
  'mark-giba': require('../../../../assets/map/marks/giba.png') as number,
  'mark-bache': require('../../../../assets/map/marks/bache.png') as number,
  'mark-buzon': require('../../../../assets/map/marks/buzon.png') as number,
  'mark-sumidero': require('../../../../assets/map/marks/sumidero.png') as number,
  'mark-poste': require('../../../../assets/map/marks/poste.png') as number,
  'mark-arbol': require('../../../../assets/map/marks/arbol.png') as number,
  'mark-bocacalle': require('../../../../assets/map/marks/bocacalle.png') as number,
  'mark-sardinel': require('../../../../assets/map/marks/sardinel.png') as number,
  'mark-tapa': require('../../../../assets/map/marks/tapa.png') as number,
  'mark-cono': require('../../../../assets/map/marks/cono.png') as number,
  'mark-otro': require('../../../../assets/map/marks/otro.png') as number,
};

/** The glyph of a type, for a list that shows it (the «Marcar aquí» sheet). */
export const markImageOf = (type: string): number => MARK_IMAGES[markIconId(type) as keyof typeof MARK_IMAGES];
