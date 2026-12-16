import { authorKeyOf, groupsWithPrevious, startsNewDay } from '@lilachat/shared';
import type { MensajeEnPantalla } from './types';

/** Cuánto (px) cuenta como «estar abajo»: lo mismo que la app. */
export const MARGEN_DEL_FINAL_PX = 160;

export type FilaDeLaConversacion = {
  mensaje: MensajeEnPantalla;
  /** Va el chip «Hoy / Ayer / fecha» arriba. */
  nuevoDia: boolean;
  /** Sigue al anterior del mismo autor: menos aire arriba. */
  agrupado: boolean;
  /** Cierra su bloque: lleva la hora y los checks. */
  ultimoDelGrupo: boolean;
};

const mismoBloque = (actual: MensajeEnPantalla, anterior?: MensajeEnPantalla): boolean =>
  Boolean(anterior) &&
  actual.kind !== 'system' &&
  anterior!.kind !== 'system' &&
  groupsWithPrevious({ senderId: authorKeyOf(actual), at: actual.at, previousSenderId: authorKeyOf(anterior!), previousAt: anterior!.at, isCard: Boolean(actual.card), previousIsCard: Boolean(anterior!.card) });

/** Las decisiones de dibujo de cada fila, fuera del componente (W1). */
export function filasDeLaConversacion(mensajes: MensajeEnPantalla[]): FilaDeLaConversacion[] {
  return mensajes.map((mensaje, indice) => {
    const anterior = mensajes[indice - 1];
    const siguiente = mensajes[indice + 1];
    const nuevoDia = startsNewDay(mensaje.at, anterior?.at);
    return {
      mensaje,
      nuevoDia,
      agrupado: !nuevoDia && mismoBloque(mensaje, anterior),
      ultimoDelGrupo: !siguiente || startsNewDay(siguiente.at, mensaje.at) || !mismoBloque(siguiente, mensaje),
    };
  });
}

export const estaCercaDelFinal = (medidas: { scrollTop: number; clientHeight: number; scrollHeight: number }): boolean =>
  medidas.scrollHeight - (medidas.scrollTop + medidas.clientHeight) < MARGEN_DEL_FINAL_PX;

/** What is left below the screen. */
export const gapToEnd = (list: { scrollTop: number; clientHeight: number; scrollHeight: number }): number => list.scrollHeight - (list.scrollTop + list.clientHeight);
