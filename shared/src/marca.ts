import { vividPulse } from './tokens.js';

/**
 * The Obrix mark in ONE place (FL6, spec §45). The same geometry draws the
 * Android, store and web icons (`scripts/iconos-de-la-app.mts`) and the
 * `<Logo>` of the app and the web.
 *
 * Design 17/12/2026 (José chose «Dos piezas» among four): an O that two people
 * put together, one L-shaped piece each. It replaces the four blocks of
 * 15/12, which looked like the Windows logo and filled 44 % of the icon.
 */
const { light, dark } = vividPulse.colors;
const SIDE = 1024;
/** Where the drawing starts: it fills 74 % of the tile (José 17/12: «que ocupe más espacio del cuadrado»); more, and its corners touch a round mask. */
const EDGE = 133;
const THICK = 190;
/** How short each piece's long arm falls from the other side, where the other piece starts. */
const STEP = 169;
const OUTER = 149;
const INNER = 63;

/** One piece from the top left corner; `at` places each number, so the other one is the same turned half a turn. */
function pieceFrom(at: (value: number) => number): string {
  const [near, far] = [EDGE, SIDE - EDGE];
  const inside = near + THICK;
  return [
    `M${at(near + OUTER)} ${at(near)}`,
    `H${at(far - STEP)}`,
    `V${at(inside)}`,
    `H${at(inside + INNER)}`,
    `A${INNER} ${INNER} 0 0 0 ${at(inside)} ${at(inside + INNER)}`,
    `V${at(far - THICK)}`,
    `H${at(near)}`,
    `V${at(near + OUTER)}`,
    `A${OUTER} ${OUTER} 0 0 1 ${at(near + OUTER)} ${at(near)}Z`,
  ].join('');
}

export const LOGO = {
  viewBox: SIDE,
  /** Corner radius of the tile. */
  tileRadius: 256,
  /** The drawing's box inside the tile: the same margin on the four sides. */
  edge: EDGE,
  /** The plain piece (top left) and the accent one (bottom right). */
  pieces: [pieceFrom((value) => value), pieceFrom((value) => SIDE - value)],
  tonos: {
    // The accent is the one that reads on each tile: the light lilac on graphite, the deep one on white.
    claro: { tile: light.logoTile, piece: light.onLogoTile, accent: dark.brandPrimary },
    oscuro: { tile: dark.logoTile, piece: dark.onLogoTile, accent: light.primary },
    /** White pieces: the base Android tints for themed icons. The tile is not drawn. */
    mono: { tile: light.logoTile, piece: light.surfaceContainerLowest, accent: light.surfaceContainerLowest },
  },
  /** Without its tile, straight on the app's background (the loading screen). */
  bare: {
    claro: { piece: light.logoTile, accent: light.primary },
    oscuro: { piece: dark.logoTile, accent: dark.brandPrimary },
  },
} as const;

export type TonoDeLogo = keyof typeof LOGO.tonos;

/** The two pieces as SVG paths, for whoever has no React (the icon script). */
function svgPieces(tono: TonoDeLogo): string {
  const colors = LOGO.tonos[tono];
  return `<path d="${LOGO.pieces[0]}" fill="${colors.piece}"/><path d="${LOGO.pieces[1]}" fill="${colors.accent}"/>`;
}

/**
 * The logo as a plain SVG. `conFondo` draws the tile (rounded, or full bleed
 * with `fondoCompleto`, for the maskable and apple-touch icons); without it
 * only the pieces remain, which is the foreground of Android's adaptive icon.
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
  const pieces = svgPieces(tono);
  const drawing = escala ? `<g transform="translate(${side / 2} ${side / 2}) scale(${escala}) translate(${-side / 2} ${-side / 2})">${pieces}</g>` : pieces;
  const radius = fondoCompleto ? '' : ` rx="${LOGO.tileRadius}"`;
  const tile = conFondo || fondoCompleto ? `<rect width="${side}" height="${side}"${radius} fill="${LOGO.tonos[tono].tile}"/>` : '';
  return `<svg width="${tamano}" height="${tamano}" viewBox="0 0 ${side} ${side}" xmlns="http://www.w3.org/2000/svg">${tile}${drawing}</svg>`;
}
