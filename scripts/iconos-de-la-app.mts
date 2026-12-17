/**
 * The Obrix icons, generated from the geometry in `shared/src/marca.ts`, the
 * same one `<Logo>` draws in the app and the web. The PNGs are never edited by
 * hand.
 *
 *   npx tsx scripts/iconos-de-la-app.mts
 *
 * It exists because until 25/08/2026 the app shipped with Expo's template icon,
 * and because an icon drawn separately at each size drifts at the first touch.
 * Since 15/12/2026 it also writes the web's favicon, PWA icons and share card.
 *
 * Android's adaptive icon crops the foreground with the vendor mask (circle,
 * squircle...): **the drawing lives inside the central 66 %**. Filling the
 * canvas is what produces icons with chewed corners.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOGO, svgDelLogo } from '../shared/src/marca.ts';
import { vividPulse } from '../shared/src/tokens.ts';

// `sharp` is native and heavy, and this runs once every many months: Portal's
// copy is borrowed instead of adding it to the app.
const require = createRequire(import.meta.url);
const sharp = require('/Users/josezamora/projects/Portal/node_modules/sharp') as typeof import('sharp');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'app', 'assets');
const WEB_ICONS = join(ROOT, 'web', 'public', 'icons');
const ZONA_SEGURA = 0.66;
const LIENZO = 1024;

const fondoPlano = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LIENZO} ${LIENZO}"><rect width="${LIENZO}" height="${LIENZO}" fill="${LOGO.tonos.claro.tile}"/></svg>`;

/** The notification silhouette: the pieces span 74 % of the canvas, x1.16 takes them to ~86 %. */
const NOTIFICATION_SCALE = 1.16;
/** Android shows the middle 87 % of a maskable icon: at this scale the pieces fill the same 74 % of what is seen. */
const MASKABLE_SCALE = 0.87;

const SALIDAS = [
  { carpeta: ASSETS, archivo: 'icon.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 1024 },
  { carpeta: ASSETS, archivo: 'android-icon-foreground.png', svg: svgDelLogo({ tamano: LIENZO, escala: ZONA_SEGURA }), lado: 1024 },
  { carpeta: ASSETS, archivo: 'android-icon-background.png', svg: fondoPlano, lado: 1024 },
  // Android 13+ tints the whole silhouette: white pieces.
  { carpeta: ASSETS, archivo: 'android-icon-monochrome.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'mono', escala: ZONA_SEGURA }), lado: 1024 },
  { carpeta: ASSETS, archivo: 'splash-icon.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 512 },
  { carpeta: ASSETS, archivo: 'favicon.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 96 },
  // The store one: 512 px, which is what `lila app icon` uploads.
  { carpeta: ASSETS, archivo: 'store-icon.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 512 },
  { carpeta: ASSETS, archivo: 'notification-icon.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'mono', escala: NOTIFICATION_SCALE }), lado: 96 },
  // Web (manifest.json, index.html). iOS rounds the apple-touch one itself: full bleed.
  { carpeta: WEB_ICONS, archivo: 'icon-192.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 192 },
  // The web push's small icon: the silhouette alone, as the app's (José 17/12).
  { carpeta: WEB_ICONS, archivo: 'badge-96.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'mono', escala: NOTIFICATION_SCALE }), lado: 96 },
  { carpeta: WEB_ICONS, archivo: 'icon-512.png', svg: svgDelLogo({ tamano: LIENZO, conFondo: true }), lado: 512 },
  { carpeta: WEB_ICONS, archivo: 'maskable-512.png', svg: svgDelLogo({ tamano: LIENZO, fondoCompleto: true, escala: MASKABLE_SCALE }), lado: 512 },
  // The installed web beside the APK: same name, the mark on its white tile (José 17/12: «siempre debe decir Obrix, busca otra manera»).
  { carpeta: WEB_ICONS, archivo: 'pwa-192.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'oscuro', conFondo: true }), lado: 192 },
  { carpeta: WEB_ICONS, archivo: 'pwa-512.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'oscuro', conFondo: true }), lado: 512 },
  { carpeta: WEB_ICONS, archivo: 'pwa-maskable-512.png', svg: svgDelLogo({ tamano: LIENZO, tono: 'oscuro', fondoCompleto: true, escala: MASKABLE_SCALE }), lado: 512 },
  { carpeta: WEB_ICONS, archivo: 'apple-touch-icon.png', svg: svgDelLogo({ tamano: LIENZO, fondoCompleto: true }), lado: 180 },
];

for (const salida of SALIDAS) {
  mkdirSync(salida.carpeta, { recursive: true });
  const png = await sharp(Buffer.from(salida.svg)).resize(salida.lado, salida.lado).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(join(salida.carpeta, salida.archivo), png);
  console.log(`✓ ${salida.archivo} · ${salida.lado}px · ${(png.length / 1024).toFixed(1)} KB`);
}

/** The card WhatsApp and the like show for a link (og:image, 1200x630): the tile and the name. */
const { light } = vividPulse.colors;
const OG_TILE = 300;
const ogCard =
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">` +
  `<rect width="1200" height="630" fill="${light.surfaceContainerLowest}"/>` +
  `<g transform="translate(150 165) scale(${OG_TILE / LOGO.viewBox})">${svgDelLogo({ tamano: LOGO.viewBox, conFondo: true }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>` +
  `<text x="520" y="330" font-family="Inter, Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="140" fill="${light.logoTile}">Obrix</text>` +
  `<text x="524" y="410" font-family="Inter, Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="500" font-size="40" fill="${light.onSurfaceVariant}">Chats, grupos, agenda y llamadas</text>` +
  `</svg>`;
const og = await sharp(Buffer.from(ogCard)).png({ compressionLevel: 9 }).toBuffer();
writeFileSync(join(WEB_ICONS, 'og-1200x630.png'), og);
console.log(`✓ og-1200x630.png · ${(og.length / 1024).toFixed(1)} KB`);

/**
 * The small notification icon (FL13, audit §48). Android paints it by its
 * silhouette: with the coloured app icon it showed a shapeless grey circle.
 * White on transparent, 24 dp, at each density; the native module looks it up
 * by name (`AvisoDeLlamada.iconoChico`).
 */
const RES_DEL_AVISO = join(ROOT, 'app', 'modules', 'llamada-entrante', 'android', 'src', 'main', 'res');
const DENSIDADES = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 } as const;
for (const [densidad, lado] of Object.entries(DENSIDADES)) {
  const carpeta = join(RES_DEL_AVISO, `drawable-${densidad}`);
  mkdirSync(carpeta, { recursive: true });
  const svg = svgDelLogo({ tamano: LIENZO, tono: 'mono', escala: NOTIFICATION_SCALE });
  const png = await sharp(Buffer.from(svg)).resize(lado, lado).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(join(carpeta, 'notification_icon.png'), png);
  console.log(`✓ notification_icon · ${densidad} · ${lado}px`);
}
