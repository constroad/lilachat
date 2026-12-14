import { isForwardable, type ForwardSource } from './forwardedCopy.js';

/**
 * Qué se puede hacer con un mensaje en la pulsación larga (FL9). Motor PURO.
 *
 * Antes solo había «Eliminar», sin confirmar, y aparecía en mensajes ajenos
 * (que el server rechazaba). Ahora, como WhatsApp: responder, copiar,
 * reenviar, y eliminar «para todos» (solo lo propio) o «para mí».
 */
export type AccionesDeMensaje = {
  responder: boolean;
  copiar: boolean;
  reenviar: boolean;
  editar: boolean;
  /** «Info» (FL9): quién lo leyó y a quién le llegó. Solo de lo propio. */
  info: boolean;
  eliminarParaTodos: boolean;
  eliminarParaMi: boolean;
  /** Fijar arriba del chat (19/10): `null` si no se puede (permiso, borrado o varios). */
  fijar: 'fijar' | 'desfijar' | null;
  /** «Responder en hilo» (E3, 20/10): de uno, vivo, no secreto, no aviso ni ya respuesta de un hilo. */
  hilo: boolean;
  /** La estrella personal (20/10): `null` si no se puede (borrado o chat secreto). */
  destacar: 'destacar' | 'quitar' | null;
};

export function accionesDeMensaje(params: {
  mio: boolean;
  eliminado: boolean;
  /** Tiene texto (el mensaje o el pie de una foto). */
  conTexto: boolean;
  esMedia: boolean;
  /** En un chat secreto no se reenvía: llegaría en claro a otro chat. */
  chatSecreto: boolean;
  /** Lo decide `shared/puedeEditar` (propio, texto, < 15 min, no secreto). */
  editable: boolean;
  /** Lo decide `puedeFijarEnElChat` (en un grupo, solo admins). */
  puedeFijar?: boolean;
  /** Ya está fijado: la acción es desfijar. */
  fijado?: boolean;
  /** Ya es la respuesta de un hilo: no hay hilos de hilos (E3). */
  esRespuestaDeHilo?: boolean;
  /** Ya lo destaqué: la acción es quitar la estrella. */
  destacado?: boolean;
  /** A nudge or a wink line (José, 02/11): nothing to reply to, copy or forward, only deleted. */
  funLine?: boolean;
  /**
   * The chat with myself (José 13/11): «para mí» only hides it in this device, so the other computer kept
   * showing it. There my own message is deleted on the server, which reaches every open session.
   */
  selfChat?: boolean;
  /** An app's card and I am a space or channel admin (José 13/11): I delete it for everyone. */
  appMessageByAdmin?: boolean;
}): AccionesDeMensaje {
  if (params.eliminado) {
    return { responder: false, copiar: false, reenviar: false, editar: false, info: false, eliminarParaTodos: false, eliminarParaMi: true, fijar: null, hilo: false, destacar: null };
  }
  if (params.funLine) return { ...NINGUNA, info: params.mio, eliminarParaTodos: params.mio, eliminarParaMi: true };
  return {
    responder: true,
    copiar: params.conTexto,
    // El texto viaja como texto; una foto o un archivo, por referencia (el
    // server comparte el archivo, auditoría 19/10). Desde un secreto, no.
    reenviar: (params.conTexto || params.esMedia) && !params.chatSecreto,
    editar: params.editable,
    info: params.mio,
    eliminarParaTodos: params.mio || Boolean(params.appMessageByAdmin),
    eliminarParaMi: !(params.selfChat && params.mio),
    fijar: params.puedeFijar ? (params.fijado ? 'desfijar' : 'fijar') : null,
    hilo: !params.chatSecreto && !params.esRespuestaDeHilo,
    destacar: params.chatSecreto ? null : params.destacado ? 'quitar' : 'destacar',
  };
}

const NINGUNA: AccionesDeMensaje = {
  responder: false,
  copiar: false,
  reenviar: false,
  editar: false,
  info: false,
  eliminarParaTodos: false,
  eliminarParaMi: false,
  fijar: null,
  hilo: false,
  destacar: null,
};

/**
 * Las acciones con VARIOS mensajes elegidos (FL9), como WhatsApp: responder,
 * editar e «Info» son de uno solo; copiar, reenviar y eliminar «para todos» valen si
 * valen para cada uno. «Para mí» siempre.
 */
export function accionesDeVarios(lista: readonly AccionesDeMensaje[]): AccionesDeMensaje {
  if (lista.length === 0) return NINGUNA;
  if (lista.length === 1) return lista[0] as AccionesDeMensaje;
  return {
    responder: false,
    editar: false,
    info: false,
    // Se fija de a uno, como WhatsApp; el hilo también.
    fijar: null,
    hilo: false,
    copiar: lista.every((uno) => uno.copiar),
    reenviar: lista.every((uno) => uno.reenviar),
    eliminarParaTodos: lista.every((uno) => uno.eliminarParaTodos),
    eliminarParaMi: true,
    // Como WhatsApp: quitar si todos ya tienen estrella; si no, destacar los que falten.
    destacar: lista.some((uno) => uno.destacar === null) ? null : lista.every((uno) => uno.destacar === 'quitar') ? 'quitar' : 'destacar',
  };
}

/** El texto de varios mensajes para copiar: en el orden de la conversación. */
export function textoParaCopiar(mensajes: readonly { seq: number; body?: string }[]): string {
  return [...mensajes]
    .sort((a, b) => a.seq - b.seq)
    .map((mensaje) => mensaje.body?.trim() ?? '')
    .filter(Boolean)
    .join('\n');
}

export type PasoDeReenvio = { tipo: 'texto'; texto: string } | { tipo: 'mensaje'; chatId: string; seq: number };

/** A message as the forward plan reads it: its content decides whether it goes by reference. */
export type MensajeParaReenviar = Omit<Partial<ForwardSource>, 'media'> & { chatId: string; seq: number; media?: unknown };

/**
 * Qué se manda al reenviar varios mensajes, en orden (auditoría 19/10): todo
 * lo que tiene contenido va por referencia —el server copia el texto, el
 * archivo, la tarjeta o la ubicación y marca «Reenviado» (`POST
 * /api/chats/:id/reenviar`, `forwardedCopyOf`)—. Lo vacío no sale. Desde un
 * secreto, solo el texto que existe en este teléfono.
 */
export function planDeReenvio(mensajes: readonly MensajeParaReenviar[], options: { secret?: boolean } = {}): PasoDeReenvio[] {
  return [...mensajes]
    .sort((a, b) => a.seq - b.seq)
    .flatMap((mensaje): PasoDeReenvio[] => {
      const texto = mensaje.body?.trim();
      if (!options.secret && forwardsByReference(mensaje)) return [{ tipo: 'mensaje', chatId: mensaje.chatId, seq: mensaje.seq }];
      return texto ? [{ tipo: 'texto', texto }] : [];
    });
}

/** José 13/12: a card, location or contact forwards too, not only text and files. */
export function forwardsByReference(mensaje: Omit<MensajeParaReenviar, 'chatId' | 'seq'>): boolean {
  const media = mensaje.media ? { mediaId: '' } : undefined;
  return isForwardable({ ...mensaje, kind: mensaje.kind ?? 'text', media });
}

/**
 * «Reenviar» from the full-screen viewer (José 06/12: he could not forward a photo he had opened). The same
 * guard as the long press (`accionesDeMensaje` for a media message: never from a secret chat nor once deleted)
 * and the same plan (by reference). `null` = the viewer does not offer it.
 */
export function viewerForwardSteps(params: { chatId: string; seq: number; secret: boolean; deleted?: boolean }): PasoDeReenvio[] | null {
  if (!(params.seq > 0)) return null;
  const allowed = accionesDeMensaje({ mio: false, eliminado: Boolean(params.deleted), conTexto: false, esMedia: true, chatSecreto: params.secret, editable: false }).reenviar;
  return allowed ? planDeReenvio([{ chatId: params.chatId, seq: params.seq, media: true }], { secret: params.secret }) : null;
}
