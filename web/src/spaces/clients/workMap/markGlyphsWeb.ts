import type maplibregl from 'maplibre-gl';
import { MARK_ICON_TYPES, markGlyphSvg, markIconId } from '@lilachat/shared';

/** The images are drawn at 48 px; `MARK_GLYPH_SIZE` shows them at about 17 px inside the chip. */
const GLYPH_PX = 48;
const glyphs = new Map<string, HTMLImageElement>();

/** Each element's glyph (Portal's path, in its type's color) as an image, decoded once for every map of the page. */
const ready: Promise<void> = Promise.all(
  MARK_ICON_TYPES.map(async (type) => {
    const image = new Image(GLYPH_PX, GLYPH_PX);
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markGlyphSvg(type, GLYPH_PX))}`;
    await image.decode();
    glyphs.set(markIconId(type), image);
  }),
).then(() => undefined);

const put = (map: maplibregl.Map, id: string) => {
  const image = glyphs.get(id);
  if (image && !map.hasImage(id)) map.addImage(id, image);
};

/**
 * Gives the map the elements' glyphs (José 30/12: «veo un chip y letra, no debería ser así»). A new style (the theme's
 * repaint) drops the images: MapLibre asks for each one again when it misses it.
 */
export function addMarkGlyphs(map: maplibregl.Map) {
  void ready.then(() => glyphs.forEach((_image, id) => put(map, id)));
  map.on('styleimagemissing', (event: { id: string }) => put(map, event.id));
}
