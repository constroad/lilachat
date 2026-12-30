/**
 * The glyphs of the map's elements (giba, buzón, poste…) as PNGs for the APK, made from Portal's paths in
 * `shared/src/workMapMarks.ts` (`markGlyphSvg`). The web draws the same SVG at runtime; the APK's MapLibre needs
 * images. Never edited by hand (José 30/12: «veo un chip y letra, no debería ser así»).
 *
 *   npx tsx scripts/mark-glyphs.mts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARK_ICON_TYPES, markGlyphSvg } from '../shared/src/workMapMarks.ts';

// Same as `iconos-de-la-app.mts`: Portal's copy of the native `sharp` is borrowed instead of adding it to the app.
const require = createRequire(import.meta.url);
const sharp = require('/Users/josezamora/projects/Portal/node_modules/sharp') as typeof import('sharp');

const GLYPH_PX = 48;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'assets', 'map', 'marks');

mkdirSync(OUT, { recursive: true });
for (const type of MARK_ICON_TYPES) {
  const png = await sharp(Buffer.from(markGlyphSvg(type, GLYPH_PX))).png().toBuffer();
  writeFileSync(join(OUT, `${type}.png`), png);
}
console.log(`${MARK_ICON_TYPES.length} glyphs in ${OUT}`);
