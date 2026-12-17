import { useSyncExternalStore } from 'react';
import type { MessageTarget } from '@lilachat/shared';
import type { ChatMessage, MensajeEnPantalla } from './types';

/**
 * Fotos, archivos y notas de voz que salen desde la web (auditoría 19/10),
 * como WhatsApp Web: la burbuja aparece YA con la vista local, la foto se
 * comprime (salvo «HD») y sube por detrás con su progreso. La clave del
 * cliente es UNA por archivo: reintentar no duplica el mensaje (antes nacía
 * una clave nueva en cada intento). Al subir, el mensaje confirmado se entrega
 * ANTES de quitar la pendiente: sin hueco aunque el socket esté caído.
 *
 * What waits outlives the tab (16/12): `guardar` keeps it outside the page and
 * `retomar` brings it back to the queue on the next one (`unsentFiles.ts`).
 */
export type ArchivoPendiente = {
  clientKey: string;
  chatId: string;
  archivo: Blob;
  nombre: string;
  mime: string;
  vista: string | null;
  caption?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  onda?: number[];
  /** Sent together with other photos (pending 12): a retry keeps it in its album. */
  albumId?: string;
  /** An answer to a message or a reply in a thread (José 10/11). */
  target?: MessageTarget;
  queuedAt: string;
  /** «HD»: prepared again on the next page, it is not compressed either. */
  hd?: boolean;
  preparando: boolean;
  progreso?: number;
  fallo?: string;
  /** Nobody refused it: it goes again by itself when the signal returns. */
  lackedSignal?: boolean;
};

export type DatosDeSubida = Pick<ArchivoPendiente, 'archivo' | 'nombre' | 'chatId' | 'clientKey' | 'caption' | 'width' | 'height' | 'durationMs' | 'onda'> & {
  albumId?: ArchivoPendiente['albumId'];
  target?: ArchivoPendiente['target'];
  onProgreso: (razon: number) => void;
};
export type ResultadoDeSubida = { ok: true; mensaje?: ChatMessage } | { ok: false; message: string; reintentable: boolean };

export type DependenciasDeLaCola = {
  subir: (datos: DatosDeSubida) => Promise<ResultadoDeSubida>;
  preparar: (archivo: File, hd: boolean) => Promise<{ archivo: Blob; nombre: string; mime: string; width?: number; height?: number }>;
  crearVista: (archivo: Blob) => string | null;
  revocarVista: (url: string) => void;
  uuid: () => string;
  ahora: () => string;
  /** Each file waiting is kept outside the page as it was picked, and let go when sent or discarded. */
  guardar?: (archivo: ArchivoPendiente) => void;
  soltar?: (clientKey: string) => void;
};

export type OpcionesDeEnvio = { caption?: string; hd?: boolean; durationMs?: number; onda?: number[]; albumId?: string; target?: MessageTarget };

export function crearColaDeArchivos(deps: DependenciasDeLaCola) {
  let cola: ArchivoPendiente[] = [];
  let subiendo = false;
  let alConfirmar: ((mensaje: ChatMessage) => void) | undefined;
  const oyentes = new Set<() => void>();
  const avisar = () => oyentes.forEach((oyente) => oyente());
  const cambiar = (clientKey: string, cambios: Partial<ArchivoPendiente>) => {
    cola = cola.map((uno) => (uno.clientKey === clientKey ? { ...uno, ...cambios } : uno));
    avisar();
  };
  const sacar = (clientKey: string) => {
    const archivo = cola.find((uno) => uno.clientKey === clientKey);
    if (archivo?.vista) deps.revocarVista(archivo.vista);
    cola = cola.filter((uno) => uno.clientKey !== clientKey);
    deps.soltar?.(clientKey);
    avisar();
  };
  const vistaDe = (archivo: Blob) => (archivo.type.startsWith('image/') ? deps.crearVista(archivo) : null);

  async function encolar(chatId: string, archivo: File, opciones: OpcionesDeEnvio): Promise<void> {
    const clientKey = deps.uuid();
    const waiting: ArchivoPendiente = { clientKey, chatId, archivo, nombre: archivo.name, mime: archivo.type, vista: vistaDe(archivo), queuedAt: deps.ahora(), preparando: true, ...opciones };
    cola = [...cola, waiting];
    avisar();
    // As it was picked, before compressing it: closing the page meanwhile lost the photo (José 17/12).
    deps.guardar?.(waiting);
    await prepareAndSend(waiting);
  }

  async function prepareAndSend({ clientKey, archivo, hd }: ArchivoPendiente): Promise<void> {
    try {
      cambiar(clientKey, { ...(await deps.preparar(archivo as File, Boolean(hd))), preparando: false });
    } catch {
      // It could not be compressed: it goes as it is.
      cambiar(clientKey, { preparando: false });
    }
    await drenar();
  }

  async function subirUno(archivo: ArchivoPendiente): Promise<void> {
    const resultado = await deps.subir({ ...archivo, onProgreso: (progreso) => cambiar(archivo.clientKey, { progreso }) });
    if (resultado.ok) {
      if (resultado.mensaje) alConfirmar?.(resultado.mensaje);
      return sacar(archivo.clientKey);
    }
    cambiar(archivo.clientKey, { fallo: resultado.message, progreso: undefined, lackedSignal: resultado.reintentable });
  }

  async function drenar(): Promise<void> {
    if (subiendo) return;
    subiendo = true;
    try {
      for (;;) {
        const siguiente = cola.find((uno) => !uno.fallo);
        // Si el primero todavía se prepara, se espera: subir el de atrás desordenaría el chat.
        if (!siguiente || siguiente.preparando) break;
        await subirUno(siguiente);
      }
    } finally {
      subiendo = false;
    }
  }

  return {
    encolar,
    async reintentar(clientKey: string) {
      cambiar(clientKey, { fallo: undefined });
      await drenar();
    },
    /** The signal is back: what only lacked it goes, in its order and with its same key. */
    async signalReturned() {
      cola.filter((uno) => uno.fallo && uno.lackedSignal).forEach((uno) => cambiar(uno.clientKey, { fallo: undefined }));
      await drenar();
    },
    descartar: sacar,
    /** What an earlier page could not send (`filesLeft`). */
    async retomar(archivos: ArchivoPendiente[]) {
      const missing = archivos.filter((uno) => !cola.some((otro) => otro.clientKey === uno.clientKey));
      if (missing.length === 0) return;
      cola = [...missing.map((uno) => ({ ...uno, vista: vistaDe(uno.archivo) })), ...cola];
      avisar();
      await Promise.all(missing.map(prepareAndSend));
    },
    /** Another person in this tab. */
    vaciar() {
      cola.forEach((uno) => uno.vista && deps.revocarVista(uno.vista));
      cola = [];
      avisar();
    },
    delChat: (chatId: string) => cola.filter((uno) => uno.chatId === chatId),
    tiene: (clientKey: string) => cola.some((uno) => uno.clientKey === clientKey),
    configurar(opciones: { alConfirmar?: (mensaje: ChatMessage) => void }) {
      alConfirmar = opciones.alConfirmar;
    },
    suscribir(oyente: () => void) {
      oyentes.add(oyente);
      return () => void oyentes.delete(oyente);
    },
  };
}

const tipoDe = (mime: string) => (mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : 'file');

/** Un pendiente, como lo dibuja la conversación (al final, con su estado). */
export function comoMensaje(archivo: ArchivoPendiente, yo: string): MensajeEnPantalla {
  return {
    chatId: archivo.chatId,
    seq: Number.MAX_SAFE_INTEGER,
    senderId: yo,
    clientKey: archivo.clientKey,
    kind: tipoDe(archivo.mime),
    body: archivo.caption,
    media: { url: archivo.vista ?? undefined, mime: archivo.mime, fileName: archivo.nombre, width: archivo.width, height: archivo.height, durationMs: archivo.durationMs, onda: archivo.onda },
    at: archivo.queuedAt,
    estado: archivo.fallo ? 'fallido' : 'enviando',
    motivoDelFallo: archivo.fallo,
    progreso: archivo.progreso,
    // A reply in a thread waits in its panel, not in the chat; an answer shows its quote at once.
    ...archivo.target,
  };
}

/** Lo pendiente de un chat, en vivo. */
export function usePendientesDeArchivos(cola: ReturnType<typeof crearColaDeArchivos>, chatId: string): ArchivoPendiente[] {
  return useSyncExternalStore(cola.suscribir, () => instantanea(cola, chatId));
}

/** La misma referencia mientras no cambie (lo exige `useSyncExternalStore`). */
const instantaneas = new WeakMap<object, { clave: string; valor: ArchivoPendiente[] }>();
function instantanea(cola: ReturnType<typeof crearColaDeArchivos>, chatId: string): ArchivoPendiente[] {
  const valor = cola.delChat(chatId);
  const clave = `${chatId}|${valor.map((uno) => `${uno.clientKey}:${uno.progreso ?? ''}:${uno.fallo ?? ''}:${uno.preparando}:${uno.width ?? ''}`).join(',')}`;
  const previa = instantaneas.get(cola);
  if (previa?.clave === clave) return previa.valor;
  instantaneas.set(cola, { clave, valor });
  return valor;
}
