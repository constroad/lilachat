import { CHAT_BACKGROUND_CATALOG, CHAT_BACKGROUND_GROUPS, type ChatBackground, type ChatBackgroundGroup, type ChatBackgroundLook } from './chatBackgroundCatalog.js';
import { textureTileBody, textureTileSize, textureTileSvg } from './chatBackgroundTextures.js';
import { hexARgb } from './tema.js';

export * from './chatBackgroundCatalog.js';

/**
 * The chat background each person picks (José 15/12: «Degradado», «Puntos», «Liso» and more, «como un market»),
 * drawn the same on the web (CSS layers) and in the APK (one SVG over the whole chat, no image to decode). The
 * recipes live in `chatBackgroundCatalog.ts`; this file looks them up and renders them. PURE.
 */
export type ChatBackgroundMode = 'light' | 'dark';
export const CHAT_BACKGROUNDS: readonly ChatBackground[] = CHAT_BACKGROUND_CATALOG;
/** Everyone who never chose sees this one (prototype o9 v5). */
export const DEFAULT_CHAT_BACKGROUND = 'degradado';

/** Where a glow fades out completely, as a share of its radius (the prototype's `transparent 60%`). */
const GLOW_FADE = 0.6;

const BY_ID = new Map(CHAT_BACKGROUNDS.map((background) => [background.id, background]));

export const isChatBackgroundId = (value: unknown): value is string => typeof value === 'string' && BY_ID.has(value);

/** The background to draw: an unknown, missing or removed id draws the default, never an empty chat. */
export function resolveChatBackground(id: unknown): ChatBackground {
  return (isChatBackgroundId(id) ? BY_ID.get(id) : undefined) ?? BY_ID.get(DEFAULT_CHAT_BACKGROUND)!;
}

/** The gallery: the groups in order, each with its backgrounds. */
export function chatBackgroundsByGroup(): { id: ChatBackgroundGroup; name: string; backgrounds: ChatBackground[] }[] {
  return CHAT_BACKGROUND_GROUPS.map((group) => ({ ...group, backgrounds: CHAT_BACKGROUNDS.filter((background) => background.group === group.id) }));
}

const lookOf = (id: unknown, mode: ChatBackgroundMode): ChatBackgroundLook => resolveChatBackground(id)[mode];

const rgba = (hex: string, opacity: number) => `rgba(${hexARgb(hex).split(' ').join(', ')}, ${opacity})`;
const percent = (share: number) => `${Math.round(share * 100)}%`;

export type ChatBackgroundCss = { backgroundColor: string; backgroundImage: string; backgroundSize: string; backgroundRepeat: string };

/** The web's background: the texture on top, then the glows, over the base color. */
export function chatBackgroundCss(id: unknown, mode: ChatBackgroundMode): ChatBackgroundCss {
  const look = lookOf(id, mode);
  const images: string[] = [];
  const sizes: string[] = [];
  if (look.texture) {
    const { kind, ink, opacity } = look.texture;
    images.push(`url("data:image/svg+xml,${encodeURIComponent(textureTileSvg(kind, ink, opacity))}")`);
    sizes.push(`${textureTileSize(kind)}px ${textureTileSize(kind)}px`);
  }
  for (const glow of look.glows) {
    const shape = `${percent(glow.width)} ${percent(glow.height)} at ${percent(glow.x)} ${percent(glow.y)}`;
    images.push(`radial-gradient(${shape}, ${rgba(glow.color, glow.opacity)}, ${rgba(glow.color, 0)} ${percent(glow.fade ?? GLOW_FADE)})`);
    sizes.push('auto');
  }
  return { backgroundColor: look.base, backgroundImage: images.join(', ') || 'none', backgroundSize: sizes.join(', ') || 'auto', backgroundRepeat: 'repeat' };
}

/** One glow as an SVG radial gradient: a unit circle at the corner, stretched to the CSS ellipse. */
function glowGradient(glow: ChatBackgroundLook['glows'][number], index: number): string {
  const transform = `translate(${glow.x} ${glow.y}) scale(${glow.width} ${glow.height})`;
  const stop = (offset: number, opacity: number) => `<stop offset="${offset}" stop-color="${glow.color}" stop-opacity="${opacity}"/>`;
  return `<radialGradient id="g${index}" cx="0" cy="0" r="1" gradientTransform="${transform}">${stop(0, glow.opacity)}${stop(glow.fade ?? GLOW_FADE, 0)}</radialGradient>`;
}

const FULL = 'width="100%" height="100%"';

/** The APK's background: one full-size SVG with the base, the glows and the texture's pattern, in the CSS order. */
export function chatBackgroundSvg(id: unknown, mode: ChatBackgroundMode): string {
  const look = lookOf(id, mode);
  const defs = look.glows.map(glowGradient);
  const layers = [`<rect ${FULL} fill="${look.base}"/>`, ...look.glows.map((_, index) => `<rect ${FULL} fill="url(#g${index})"/>`)];
  if (look.texture) {
    const { kind, ink, opacity } = look.texture;
    const size = textureTileSize(kind);
    defs.push(`<pattern id="tx" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${textureTileBody(kind, ink, opacity)}</pattern>`);
    layers.push(`<rect ${FULL} fill="url(#tx)"/>`);
  }
  const definitions = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" ${FULL}>${definitions}${layers.join('')}</svg>`;
}
