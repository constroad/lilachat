import type { TextureKind } from './chatBackgroundTextures.js';
import { WALLPAPER_INK } from './chatWallpaper.js';
import { paletaDe } from './tema.js';

/**
 * The recipes of the chat backgrounds (José 15/12), the ONE place with their colors: screens never write a hex.
 * A look is a base color, soft elliptic glows from the corners (`x`, `y`, `width`, `height` as shares of the chat,
 * like CSS `radial-gradient(W H at X Y)`) and at most one fine texture. «Básicos» come from prototype o9 v5.
 */
export type ChatBackgroundGroup = 'basicos' | 'degradados' | 'auroras' | 'texturas' | 'colores' | 'dibujos';
/** `fade`: where the color is gone, as a share of the radius (0.6 by default, like the prototype; 1 for the auroras). */
export type ChatBackgroundGlow = { x: number; y: number; width: number; height: number; color: string; opacity: number; fade?: number };
export type ChatBackgroundTexture = { kind: TextureKind; ink: string; opacity: number };
export type ChatBackgroundLook = { base: string; glows: readonly ChatBackgroundGlow[]; texture?: ChatBackgroundTexture };
export type ChatBackground = { id: string; name: string; group: ChatBackgroundGroup; light: ChatBackgroundLook; dark: ChatBackgroundLook };

export const CHAT_BACKGROUND_GROUPS: readonly { id: ChatBackgroundGroup; name: string }[] = [
  { id: 'basicos', name: 'Básicos' },
  { id: 'degradados', name: 'Degradados' },
  { id: 'auroras', name: 'Auroras' },
  { id: 'texturas', name: 'Texturas' },
  { id: 'colores', name: 'Colores' },
  { id: 'dibujos', name: 'Dibujos de obra' },
];

const CHAT_LIGHT = paletaDe('light')['fondo-chat'];
const CHAT_DARK = paletaDe('dark')['fondo-chat'];
/** The prototype's inks: near-black on light, white on dark. */
const INK_LIGHT = '#141416';
const INK_DARK = '#ffffff';

/** A light from the top-right corner and a shade from the bottom-left one: the shape of every gradient here. */
const corners = (top: [string, number], bottom: [string, number]): ChatBackgroundGlow[] => [
  { x: 1, y: 0, width: 1.2, height: 0.7, color: top[0], opacity: top[1] },
  { x: 0, y: 1, width: 0.9, height: 0.6, color: bottom[0], opacity: bottom[1] },
];

const gradient = (id: string, name: string, light: [string, [string, number], [string, number]], dark: [string, [string, number], [string, number]]): ChatBackground => ({
  id,
  name,
  group: 'degradados',
  light: { base: light[0], glows: corners(light[1], light[2]) },
  dark: { base: dark[0], glows: corners(dark[1], dark[2]) },
});

/** Dots cover less of the chat than lines: they take a little more ink to read as the same texture. */
const INK_OPACITY: Record<'light' | 'dark', Partial<Record<TextureKind, number>> & { lines: number }> = {
  light: { dots: 0.07, 'fine-dots': 0.09, lines: 0.05 },
  dark: { dots: 0.06, 'fine-dots': 0.08, lines: 0.045 },
};

const texture = (id: string, name: string, kind: TextureKind, group: ChatBackgroundGroup = 'texturas'): ChatBackground => ({
  id,
  name,
  group,
  light: { base: CHAT_LIGHT, glows: [], texture: { kind, ink: INK_LIGHT, opacity: INK_OPACITY.light[kind] ?? INK_OPACITY.light.lines } },
  dark: { base: CHAT_DARK, glows: [], texture: { kind, ink: INK_DARK, opacity: INK_OPACITY.dark[kind] ?? INK_OPACITY.dark.lines } },
});

const flat = (id: string, name: string, light: string, dark: string): ChatBackground => ({ id, name, group: 'colores', light: { base: light, glows: [] }, dark: { base: dark, glows: [] } });

const BASICS: ChatBackground[] = [
  {
    id: 'degradado',
    name: 'Degradado',
    group: 'basicos',
    light: { base: CHAT_LIGHT, glows: corners(['#6a45d9', 0.09], [INK_LIGHT, 0.05]) },
    dark: { base: CHAT_DARK, glows: corners(['#b39dff', 0.08], [INK_DARK, 0.03]) },
  },
  texture('puntos', 'Puntos', 'dots', 'basicos'),
  { id: 'liso', name: 'Liso', group: 'basicos', light: { base: CHAT_LIGHT, glows: [] }, dark: { base: CHAT_DARK, glows: [] } },
];

const GRADIENTS: ChatBackground[] = [
  gradient('lila', 'Lila', [CHAT_LIGHT, ['#8b5cf6', 0.16], ['#c084fc', 0.1]], [CHAT_DARK, ['#8b5cf6', 0.16], ['#c084fc', 0.08]]),
  gradient('grafito', 'Grafito', ['#f2f2f4', ['#3f3f46', 0.1], ['#71717a', 0.06]], ['#121214', ['#a1a1aa', 0.08], ['#52525b', 0.08]]),
  gradient('arena', 'Arena', ['#f7f3ec', ['#d4a373', 0.2], ['#b08968', 0.08]], ['#16130f', ['#d4a373', 0.1], ['#7f5539', 0.1]]),
  gradient('salvia', 'Verde salvia', ['#f1f5f1', ['#84a98c', 0.22], ['#52796f', 0.08]], ['#0f1512', ['#84a98c', 0.1], ['#354f52', 0.12]]),
  gradient('niebla', 'Azul niebla', ['#f0f4f8', ['#7da0c4', 0.2], ['#4a6fa5', 0.07]], ['#0e1420', ['#7da0c4', 0.1], ['#4a6fa5', 0.1]]),
  gradient('aurora', 'Lila y cielo', [CHAT_LIGHT, ['#8b5cf6', 0.12], ['#38bdf8', 0.1]], [CHAT_DARK, ['#8b5cf6', 0.12], ['#22d3ee', 0.07]]),
];

/** Where the four colors of an aurora sit: two upper corners, two lower ones, each a wide ellipse. */
const AURORA_SPOTS = [
  { x: 0, y: 0, width: 1.1, height: 0.75 },
  { x: 1, y: 0.15, width: 1, height: 0.8 },
  { x: 1, y: 1, width: 1.1, height: 0.75 },
  { x: 0, y: 0.85, width: 1, height: 0.7 },
] as const;
type AuroraInk = [string, number];

/** A phone-wallpaper look (José 15/12: «imágenes premium»), drawn: four soft colors melting over a tinted base. */
const aurora = (id: string, name: string, light: [string, ...AuroraInk[]], dark: [string, ...AuroraInk[]]): ChatBackground => {
  const look = ([base, ...inks]: [string, ...AuroraInk[]]): ChatBackgroundLook => ({
    base,
    glows: inks.map(([color, opacity], index) => ({ ...AURORA_SPOTS[index % AURORA_SPOTS.length]!, color, opacity, fade: 1 })),
  });
  return { id, name, group: 'auroras', light: look(light), dark: look(dark) };
};

const AURORAS: ChatBackground[] = [
  aurora('atardecer', 'Atardecer', ['#fff4ee', ['#fb923c', 0.3], ['#f472b6', 0.28], ['#a78bfa', 0.3], ['#fde68a', 0.35]], ['#1a0f14', ['#fb923c', 0.22], ['#f472b6', 0.2], ['#a78bfa', 0.24], ['#fde68a', 0.14]]),
  aurora('oceano', 'Océano', ['#eef6fb', ['#38bdf8', 0.28], ['#2dd4bf', 0.24], ['#6366f1', 0.22], ['#a5f3fc', 0.3]], ['#07131f', ['#0ea5e9', 0.22], ['#14b8a6', 0.18], ['#6366f1', 0.24], ['#0891b2', 0.14]]),
  aurora('nebulosa', 'Nebulosa', ['#f6f1fd', ['#c084fc', 0.3], ['#f9a8d4', 0.28], ['#93c5fd', 0.26], ['#ddd6fe', 0.35]], ['#120c22', ['#a855f7', 0.24], ['#ec4899', 0.16], ['#3b82f6', 0.2], ['#7c3aed', 0.18]]),
  aurora('bosque', 'Bosque', ['#f1f7f2', ['#86efac', 0.26], ['#5eead4', 0.22], ['#bef264', 0.24], ['#a7f3d0', 0.3]], ['#08140f', ['#22c55e', 0.14], ['#14b8a6', 0.16], ['#65a30d', 0.12], ['#10b981', 0.12]]),
  aurora('desierto', 'Desierto', ['#fbf5ec', ['#fbbf24', 0.26], ['#fb7185', 0.2], ['#fdba74', 0.3], ['#fde68a', 0.3]], ['#1a130b', ['#f59e0b', 0.16], ['#e11d48', 0.12], ['#ea580c', 0.14], ['#ca8a04', 0.12]]),
  aurora('medianoche', 'Medianoche', ['#eef0fb', ['#818cf8', 0.3], ['#c4b5fd', 0.28], ['#60a5fa', 0.22], ['#e0e7ff', 0.4]], ['#0a0c1d', ['#4f46e5', 0.3], ['#7c3aed', 0.24], ['#2563eb', 0.22], ['#1e1b4b', 0.4]]),
];

const TEXTURES: ChatBackground[] = [
  texture('puntos-finos', 'Puntos finos', 'fine-dots'),
  texture('diagonales', 'Líneas diagonales', 'diagonal'),
  texture('cuadricula', 'Cuadrícula', 'grid'),
  texture('topografico', 'Topográfico', 'topography'),
];

const COLORS: ChatBackground[] = [
  flat('lavanda', 'Lavanda', '#ede9fe', '#1a1530'),
  flat('cielo', 'Cielo', '#e4f1fb', '#0c1a2a'),
  flat('menta', 'Menta', '#e3f6ea', '#0d1f17'),
  flat('pistacho', 'Pistacho', '#eff7dc', '#161d0c'),
  flat('marfil', 'Marfil', '#fdf8ec', '#1a170f'),
  flat('durazno', 'Durazno', '#ffedd5', '#22160d'),
  flat('rosa', 'Rosa', '#fce7f3', '#22101b'),
  flat('coral', 'Coral', '#ffe4e6', '#241113'),
  flat('perla', 'Gris perla', '#f1f1f3', '#141416'),
];

/** The old wallpaper (José 26/11), kept for whoever liked it. */
const DOODLES: ChatBackground = {
  id: 'obra',
  name: 'Dibujos de obra',
  group: 'dibujos',
  light: { base: CHAT_LIGHT, glows: [], texture: { kind: 'doodles', ink: WALLPAPER_INK.light.stroke, opacity: WALLPAPER_INK.light.opacity } },
  dark: { base: CHAT_DARK, glows: [], texture: { kind: 'doodles', ink: WALLPAPER_INK.dark.stroke, opacity: WALLPAPER_INK.dark.opacity } },
};

export const CHAT_BACKGROUND_CATALOG: readonly ChatBackground[] = [...BASICS, ...GRADIENTS, ...AURORAS, ...TEXTURES, ...COLORS, DOODLES];
