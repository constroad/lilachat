/** The gallery of chat backgrounds (José 15/12): its grid by the width the gallery really has. PURE. */
const GAP = 10;
/** Five per row once the content is a tablet's (a 600 dp screen minus its padding). */
const TABLET_FROM = 560;
const PHONE_COLUMNS = 3;
const TABLET_COLUMNS = 5;
/** A phone's screen, so the mini chat reads like the real one. */
const TILE_RATIO = 1.45;
/** Before the first layout the width is 0: a phone's content is better than an empty tile. */
const FALLBACK_WIDTH = 328;

export type GalleryLayout = { columns: number; gap: number; tileWidth: number; tileHeight: number };

/** `contentWidth` from the gallery's own `onLayout`; tiles round DOWN, or a fraction of a pixel wraps the last one. */
export function galleryLayout(contentWidth: number): GalleryLayout {
  const width = contentWidth > 0 ? contentWidth : FALLBACK_WIDTH;
  const columns = width >= TABLET_FROM ? TABLET_COLUMNS : PHONE_COLUMNS;
  const tileWidth = Math.floor(((width - GAP * (columns - 1)) / columns) * 10) / 10;
  return { columns, gap: GAP, tileWidth, tileHeight: Math.round(tileWidth * TILE_RATIO) };
}
