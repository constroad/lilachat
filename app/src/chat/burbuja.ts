/**
 * Las reglas de forma de una burbuja (FL3, spec §45; One UI 15/12, prototipo
 * `out_o9/v5`). Puras: la burbuja solo las dibuja.
 */
const RADIO = 20;
const RADIO_INTERNO = 6;
const RADIO_COLA = 6;
/** A photo or video alone (prototype `.media`): 18 all around, no tail. */
const RADIO_MEDIA = 18;

export type Radios = { arribaIzq: number; arribaDer: number; abajoIzq: number; abajoDer: number };

/**
 * Radio 20; dentro de un bloque del mismo autor, las esquinas de SU lado que
 * tocan a la vecina bajan a 6; la última del bloque lleva la cola (6) abajo
 * del lado del autor. Así se lee un bloque como una sola voz, como WhatsApp.
 * Una foto o un video solos (`soloMedia`): 18 y sin cola.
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
