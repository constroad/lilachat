/**
 * El avatar sin foto, igual en toda la app (FL13, auditoría §48). PURO. Como
 * el diseño FL6 de Stitch: dos iniciales sobre un tono por persona. Un número
 * de teléfono no tiene iniciales: va el ícono de persona, como WhatsApp.
 */
import { AVATAR_TONES, avatarToneOf, type AvatarTone } from '@lilachat/shared';

export const TONOS_DE_AVATAR = AVATAR_TONES;
export type TonoDeAvatar = AvatarTone;

const primeraLetra = (palabra: string): string => [...palabra].find((caracter) => /\p{L}/u.test(caracter)) ?? '';

export function inicialesDe(nombre: string): string | null {
  const palabras = nombre.trim().split(/\s+/).filter((palabra) => primeraLetra(palabra));
  if (palabras.length === 0) return null;
  if (palabras.length === 1) {
    const letras = [...palabras[0]!].filter((caracter) => /\p{L}/u.test(caracter));
    return letras.slice(0, 2).join('').toUpperCase();
  }
  return (primeraLetra(palabras[0]!) + primeraLetra(palabras[1]!)).toUpperCase();
}

/** The hash lives in shared since 15/12: channels take their tone from it too. */
export const tonoDeAvatar = (clave: string): TonoDeAvatar => avatarToneOf(clave);
