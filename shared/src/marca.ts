import { vividPulse } from './tokens.js';

/**
 * The Obrix mark in ONE place (FL6, spec §45). The same geometry draws the
 * Android, store and web icons (`scripts/iconos-de-la-app.mts`) and the
 * `<Logo>` of the app and the web.
 *
 * Design 15/12/2026 (the One UI prototype José approved, `.stitch-work/out_o9/v5`):
 * a graphite rounded tile with four blocks, a building going up; three white
 * and the bottom-right one in the lilac accent. It replaces the two Lilachat
 * bubbles (17/10/2026).
 *
 * The prototype draws it in 32 units: tile radius 10, 6-unit blocks at 9 and
 * 17. Here it is 1024 (x32).
 */
const { light, dark } = vividPulse.colors;
const UNIT = 32;

export const LOGO = {
  viewBox: 1024,
  /** Corner radius of the tile (10 of 32). */
  tileRadius: 10 * UNIT,
  /** Side of each block (6 of 32). */
  block: 6 * UNIT,
  /** Top-left corner of the three plain blocks. */
  blocks: [
    [9 * UNIT, 9 * UNIT],
    [17 * UNIT, 9 * UNIT],
    [9 * UNIT, 17 * UNIT],
  ],
  /** Top-left corner of the accent block (bottom right). */
  accentBlock: [17 * UNIT, 17 * UNIT],
  tonos: {
    claro: { tile: light.logoTile, block: light.onLogoTile, accent: light.primary },
    oscuro: { tile: dark.logoTile, block: dark.onLogoTile, accent: dark.brandPrimary },
    /** White blocks: the base Android tints for themed icons. The tile is not drawn. */
    mono: { tile: light.logoTile, block: light.surfaceContainerLowest, accent: light.surfaceContainerLowest },
  },
} as const;

export type TonoDeLogo = keyof typeof LOGO.tonos;

/** The four blocks as SVG rects, for whoever has no React (the icon script). */
function svgBlocks(tono: TonoDeLogo): string {
  const colors = LOGO.tonos[tono];
  const rect = ([x, y]: readonly [number, number], fill: string) =>
    `<rect x="${x}" y="${y}" width="${LOGO.block}" height="${LOGO.block}" fill="${fill}"/>`;
  return LOGO.blocks.map((at) => rect(at, colors.block)).join('') + rect(LOGO.accentBlock, colors.accent);
}

/**
 * The logo as a plain SVG. `conFondo` draws the tile (rounded, or full bleed
 * with `fondoCompleto`, for the maskable and apple-touch icons); without it
 * only the blocks remain, which is the foreground of Android's adaptive icon.
 * `escala` < 1 shrinks the drawing toward the centre: the adaptive foreground
 * must live inside the 66 % the vendor mask does not crop.
 */
export function svgDelLogo(opciones: {
  tamano: number;
  tono?: TonoDeLogo;
  conFondo?: boolean;
  fondoCompleto?: boolean;
  escala?: number;
}): string {
  const { tamano, tono = 'claro', conFondo = false, fondoCompleto = false, escala } = opciones;
  const side = LOGO.viewBox;
  const blocks = svgBlocks(tono);
  const drawing = escala ? `<g transform="translate(${side / 2} ${side / 2}) scale(${escala}) translate(${-side / 2} ${-side / 2})">${blocks}</g>` : blocks;
  const radius = fondoCompleto ? '' : ` rx="${LOGO.tileRadius}"`;
  const tile = conFondo || fondoCompleto ? `<rect width="${side}" height="${side}"${radius} fill="${LOGO.tonos[tono].tile}"/>` : '';
  return `<svg width="${tamano}" height="${tamano}" viewBox="0 0 ${side} ${side}" xmlns="http://www.w3.org/2000/svg">${tile}${drawing}</svg>`;
}
