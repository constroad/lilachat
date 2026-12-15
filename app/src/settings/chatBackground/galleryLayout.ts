/** The gallery of chat backgrounds (José 15/12): its grid by screen width. PURE. */
const PAGE_PADDING = 16;
const GAP = 10;
/** On a tablet or a turned phone the gallery stays a readable column, not a wall of tiles. */
const MAX_CONTENT = 720;
const TABLET_FROM = 600;
const PHONE_COLUMNS = 3;
const TABLET_COLUMNS = 5;
/** A phone's screen, so the mini chat reads like the real one. */
const TILE_RATIO = 1.45;
/** Before the first layout the width is 0: a phone's tile is better than an empty one. */
const FALLBACK_WIDTH = 360;

export type GalleryLayout = { columns: number; gap: number; tileWidth: number; tileHeight: number };

export function galleryLayout(windowWidth: number): GalleryLayout {
  const width = windowWidth > 0 ? windowWidth : FALLBACK_WIDTH;
  const content = Math.min(width, MAX_CONTENT) - PAGE_PADDING * 2;
  const columns = width >= TABLET_FROM ? TABLET_COLUMNS : PHONE_COLUMNS;
  const tileWidth = (content - GAP * (columns - 1)) / columns;
  return { columns, gap: GAP, tileWidth, tileHeight: Math.round(tileWidth * TILE_RATIO) };
}
