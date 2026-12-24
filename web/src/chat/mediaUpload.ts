import { isRetryableUploadStatus, memoryResumeStore, sendChatFile, UPLOAD_TIMEOUT_MS, validateMedia, xhrTransport, type XhrLike } from '@lilachat/shared';
import { stampOfFile } from './camera/shotStamp';
import type { DatosDeSubida, ResultadoDeSubida } from './colaDeArchivos';
import type { ChatMessage } from './types';

/**
 * A photo or a file from the web.
 *
 * **The SAME check the server runs** (`validateMedia`, shared): if the browser
 * took something the server refuses, the person would wait for it to go up and
 * see it die on arrival. It stops before touching the network.
 *
 * In resumable pieces (José 30/11, `shared/src/resumableUpload.ts`): a big
 * video goes up as `Blob` slices, never read whole, with progress; a cut is
 * resumed from where the server stopped. The key comes from the queue, one per
 * file, so a retry neither duplicates the message nor starts from zero while
 * the tab lives. The server answers the confirmed message.
 */
const resumeStore = memoryResumeStore();

export function subirArchivo(datos: DatosDeSubida & { jwt: string; mime: string }): Promise<ResultadoDeSubida> {
  const veredicto = validateMedia({ mimeType: datos.mime, sizeBytes: datos.archivo.size });
  if (!veredicto.ok) return Promise.resolve({ ok: false, message: veredicto.reason, reintentable: false });
  const transport = xhrTransport({ create: () => new XMLHttpRequest() as unknown as XhrLike, readChunk: (range) => datos.archivo.slice(range.start, range.end), timeoutMs: UPLOAD_TIMEOUT_MS });
  // A shot of Lilachat's camera carries its stamp (José 13/11): the server burns it once, as from the APK.
  const stamp = datos.archivo instanceof File ? stampOfFile(datos.archivo) : undefined;
  const fields = { chatId: datos.chatId, clientKey: datos.clientKey, fileName: datos.nombre, mimeType: datos.mime, caption: datos.caption, width: datos.width, height: datos.height, durationMs: datos.durationMs, onda: datos.onda, albumId: datos.albumId, target: datos.target, whatsapp: datos.whatsapp, stamp };
  return sendChatFile({ origin: '', token: datos.jwt, transport, store: resumeStore, stop: datos.signal }, { size: datos.archivo.size, fields }, datos.onProgreso).then((sent) =>
    sent.kind === 'failed' ? { ok: false, message: sent.reason, reintentable: sent.retryable } : leerRespuesta(sent.status, sent.text)
  );
}

/** A cut or a busy server comes back later (503, 502, 504…); 413, 403 or 400 is this file. */
export function leerRespuesta(status: number, texto: string): ResultadoDeSubida {
  let datos: Record<string, unknown> = {};
  try {
    datos = JSON.parse(texto) as Record<string, unknown>;
  } catch {
    // An answer without JSON is read by its status.
  }
  if (status >= 200 && status < 300) {
    const mensaje = datos.message as ChatMessage | undefined;
    return { ok: true, mensaje: mensaje && typeof mensaje === 'object' && typeof mensaje.seq === 'number' ? mensaje : undefined };
  }
  return { ok: false, message: typeof datos.message === 'string' ? datos.message : 'No se pudo subir el archivo.', reintentable: isRetryableUploadStatus(status) || status === 0 };
}
