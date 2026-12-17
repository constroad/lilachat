/**
 * A bubble's shape rules (FL3, spec §45; One UI 15/12, prototype
 * `out_o9/v5`). Pure: the bubble only draws them.
 */
const RADIO = 20;
const RADIO_INTERNO = 6;
const RADIO_COLA = 6;
/** A photo or video alone (prototype `.media`): 18 all around, no tail. */
const RADIO_MEDIA = 18;

export type Radios = { arribaIzq: number; arribaDer: number; abajoIzq: number; abajoDer: number };

/**
 * Radius 20; inside a run of the same author, the corners on THEIR side that
 * touch the neighbour drop to 6; the last of the run carries the tail (6) at
 * the bottom on the author's side, so a run reads as one voice, like WhatsApp.
 * A photo or a video alone (`soloMedia`): 18 and no tail.
 */
export function radiosDeBurbuja(params: { mia: boolean; conAnterior: boolean; conSiguiente: boolean; soloMedia?: boolean }): Radios {
  const radio = params.soloMedia ? RADIO_MEDIA : RADIO;
  const arribaLado = params.conAnterior ? RADIO_INTERNO : radio;
  const abajoLado = params.conSiguiente ? RADIO_INTERNO : params.soloMedia ? RADIO_MEDIA : RADIO_COLA;
  return params.mia
    ? { arribaIzq: radio, arribaDer: arribaLado, abajoIzq: radio, abajoDer: abajoLado }
    : { arribaIzq: arribaLado, arribaDer: radio, abajoIzq: abajoLado, abajoDer: radio };
}

/** En un grupo, el nombre va en la PRIMERA burbuja ajena de cada bloque. */
export function mostrarAutor(params: { esGrupo: boolean; mia: boolean; conAnterior: boolean }): boolean {
  return params.esGrupo && !params.mia && !params.conAnterior;
}

/**
 * Dónde va la hora (y los checks) de una burbuja: en UN solo lugar. Con texto,
 * al final de la última línea; una foto sin texto, encima; lo demás (voz,
 * archivo, eliminado), en su propio renglón.
 */
export function dondeVaLaHora(params: {
  conTexto: boolean;
  eliminado: boolean;
  fotoVisible: boolean;
}): 'en-el-texto' | 'sobre-la-foto' | 'renglon-propio' {
  if (params.conTexto && !params.eliminado) return 'en-el-texto';
  if (params.fotoVisible && !params.eliminado) return 'sobre-la-foto';
  return 'renglon-propio';
}

// El color de autor es compartido con la web (W2): vive en `shared`.
export { CANTIDAD_DE_COLORES_DE_AUTOR, colorDeAutor } from '@lilachat/shared';

/** El avatar del autor en un grupo (dp): 28, como WhatsApp. */
export const AVATAR_DE_AUTOR = 28;

/**
 * A bot's card goes bare in the chat, beside the avatar (prototype `.gi` + `botCard()`, José 15/12): no
 * bubble, no name, no clock. Deleted, it is a tombstone in a bubble; quoting something, the quote needs one.
 */
export function cardGoesBare(params: { hasCard: boolean; deleted: boolean; quotes: boolean; /** «Reenviado» or who shared it: that line needs the bubble. */ hasLineAbove?: boolean }): boolean {
  return params.hasCard && !params.deleted && !params.quotes && !params.hasLineAbove;
}

/**
 * Whether a bubble's column may take the whole row instead of 80 % of it. A stored note link does
 * (design nl-02), and so does a bot's card: it sizes itself (`cardWidthOf`, up to 320 dp), and at
 * 80 % of a 411 dp phone's row the column clipped its right side, the units and its clock (QA 15/12).
 */
export function bubbleTakesWholeRow(params: { storedNoteLink: boolean; botCard: boolean }): boolean {
  return params.storedNoteLink || params.botCard;
}
