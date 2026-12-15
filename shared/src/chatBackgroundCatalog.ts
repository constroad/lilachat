import type { TextureKind } from './chatBackgroundTextures.js';
import { WALLPAPER_INK } from './chatWallpaper.js';
import { paletaDe } from './tema.js';

/**
 * The recipes of the chat backgrounds (José 15/12), the ONE place with their colors: screens never write a hex.
 * A look is a base color, soft elliptic glows from the corners (`x`, `y`, `width`, `height` as shares of the chat,
 * like CSS `radial-gradient(W H at X Y)`) and at most one fine texture. «Básicos» come from prototype o9 v5.
 */
export type ChatBackgroundGroup = 'basicos' | 'degradados' | 'texturas' | 'colores' | 'dibujos';
export type ChatBackgroundGlow = { x: number; y: number; width: number; height: number; color: string; opacity: number };
export type ChatBackgroundTexture = { kind: TextureKind; ink: string; opacity: number };
export type ChatBackgroundLook = { base: string; glows: readonly ChatBackgroundGlow[]; texture?: ChatBackgroundTexture };
export type ChatBackground = { id: string; name: string; group: ChatBackgroundGroup; light: ChatBackgroundLook; dark: ChatBackgroundLook };

export const CHAT_BACKGROUND_GROUPS: readonly { id: ChatBackgroundGroup; name: string }[] = [
  { id: 'basicos', name: 'Básicos' },
  { id: 'degradados', name: 'Degradados' },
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
  gradient('aurora', 'Aurora', [CHAT_LIGHT, ['#8b5cf6', 0.12], ['#38bdf8', 0.1]], [CHAT_DARK, ['#8b5cf6', 0.12], ['#22d3ee', 0.07]]),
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

export const CHAT_BACKGROUND_CATALOG: readonly ChatBackground[] = [...BASICS, ...GRADIENTS, ...TEXTURES, ...COLORS, DOODLES];
