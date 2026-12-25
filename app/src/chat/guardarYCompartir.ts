import * as FileSystem from 'expo-file-system/legacy';
// **`expo-media-library/legacy`, NO la raíz.** En SDK 57 la raíz pasó a la API
// nueva basada en clases y `saveToLibraryAsync` quedó en `/legacy`. Llamarla
// desde la raíz no revienta: avisa por consola y falla en silencio — «No pudimos
// guardarla en la galería» sin más pista.
//
// Es EXACTAMENTE el mismo pozo que `expo-contacts` (bug de los esqueletos
// eternos del 26/08/2026). Con dos módulos ya pisados, la regla para SDK 57 es:
// si una función clásica de un módulo de Expo falla sin explicación, mirar
// primero si se mudó a `/legacy`.
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import * as IntentLauncher from 'expo-intent-launcher';
import { nombreLimpio, openableMime, openCopyPath } from './archivoDescargado';
import { fileOpening, openingPercentOf } from './fileOpening';

/**
 * Guardar una foto en la galería y compartirla. Los efectos, aparte del motor.
 *
 * Las dos empiezan igual —la foto vive en el servidor y hay que bajarla a un
 * archivo local— y por eso comparten `bajarACache`. Lo que cambia es el destino.
 *
 * **Nunca lanzan.** Devuelven un resultado que la pantalla puede mostrar: una
 * descarga que falla en silencio se lee como que la app ignoró el toque, y es la
 * queja que sigue a «no me deja guardar las fotos».
 */
export type Resultado = { ok: true } | { ok: false; motivo: string };

type Download = { ok: true; uri: string } | { ok: false; motivo: string } | { ok: false; cancelled: true };

const FALLBACK_NAME = 'el archivo';
/** Bytes in a KB, for the log line. */
const KB = 1024;

/** The download with its progress on screen and «Cancelar» (José 25/12); written to `.part` until it is whole. */
async function downloadWithProgress(url: string, target: string, name: string): Promise<Download> {
  const partial = `${target}.part`;
  let cancelled = false;
  let id = 0;
  const task = FileSystem.createDownloadResumable(url, partial, {}, ({ totalBytesWritten, totalBytesExpectedToWrite }) =>
    fileOpening.progress(id, openingPercentOf(totalBytesWritten, totalBytesExpectedToWrite))
  );
  id = fileOpening.begin(name, () => {
    cancelled = true;
    void task.cancelAsync().catch(() => undefined);
  });
  try {
    const done = await task.downloadAsync();
    if (cancelled || !done) return { ok: false, cancelled: true };
    if (done.status < 200 || done.status >= 300) return { ok: false, motivo: 'No pudimos descargar el archivo.' };
    await FileSystem.moveAsync({ from: partial, to: target });
    return { ok: true, uri: target };
  } catch {
    return cancelled ? { ok: false, cancelled: true } : { ok: false, motivo: 'Sin conexión para descargar el archivo.' };
  } finally {
    fileOpening.end(id);
    if (cancelled) await FileSystem.deleteAsync(partial, { idempotent: true }).catch(() => undefined);
  }
}

/**
 * Se baja a la CACHE y no a documentos: es una copia de trabajo. Lo que hay que
 * conservar es lo que después se copia a la galería; dejar además el original en
 * el almacenamiento de la app sería ocupar el doble para nada.
 *
 * One copy per file, reused (José 25/12: «Abrir demora una vida»): every «Abrir»
 * downloaded the whole file again, with nothing on screen, before the app chooser
 * showed up. Now the second time opens at once, and the first one shows how much is
 * left (`FileOpeningHost`). Android empties the cache when it needs the space.
 */
async function bajarACache(params: {
  url: string;
  cuando: Date;
  mime?: string;
  seq: number;
  /** El nombre original del archivo, para que un documento baje con SU nombre. */
  nombre?: string;
}): Promise<Download> {
  const target = `${FileSystem.cacheDirectory}${openCopyPath({ ...params, original: params.nombre })}`;
  const startedAt = Date.now();
  try {
    const kept = await FileSystem.getInfoAsync(target);
    if (kept.exists && kept.size > 0) {
      console.info('[open-file] ready', { ms: Date.now() - startedAt, cached: true, kb: Math.round(kept.size / KB) });
      return { ok: true, uri: target };
    }
    await FileSystem.makeDirectoryAsync(target.slice(0, target.lastIndexOf('/')), { intermediates: true });
    // A secret chat's file is already decrypted on the phone (pending 118): it is copied, not downloaded.
    if (params.url.startsWith('file:')) {
      await FileSystem.copyAsync({ from: params.url, to: target });
      return { ok: true, uri: target };
    }
  } catch {
    return { ok: false, motivo: 'No pudimos preparar el archivo en el teléfono.' };
  }
  const fetched = await downloadWithProgress(params.url, target, params.nombre ? nombreLimpio(params.nombre) : FALLBACK_NAME);
  if (fetched.ok) console.info('[open-file] ready', { ms: Date.now() - startedAt, cached: false });
  return fetched;
}

/** A cancelled download is no error: the person chose it, there is nothing to say. */
const asResult = (failed: Exclude<Download, { ok: true }>): Resultado => ('cancelled' in failed ? { ok: true } : failed);

/**
 * Guarda en la galería del teléfono.
 *
 * El permiso se pide con `writeOnly`: para copiar una foto NO hace falta poder
 * leer toda la galería de la persona, y pedir de más es la clase de permiso que
 * hace desinstalar una app.
 */
export async function guardarEnGaleria(params: {
  url: string;
  cuando: Date;
  mime?: string;
  seq: number;
}): Promise<Resultado> {
  const permiso = await MediaLibrary.requestPermissionsAsync(true);
  if (!permiso.granted) {
    return { ok: false, motivo: 'Necesitamos permiso para guardar en tu galería.' };
  }

  const bajada = await bajarACache(params);
  if (!bajada.ok) return asResult(bajada);

  try {
    await MediaLibrary.saveToLibraryAsync(bajada.uri);
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'No pudimos guardarla en la galería.' };
  } finally {
    // La copia de trabajo se borra pase lo que pase: si no, cada foto guardada
    // deja un duplicado ocupando espacio que nadie va a limpiar nunca.
    await FileSystem.deleteAsync(bajada.uri, { idempotent: true }).catch(() => {});
  }
}

/**
 * Abre la hoja de compartir del sistema.
 *
 * **La copia NO se borra acá**, a diferencia de guardar: la hoja de compartir es
 * asíncrona y sigue viva después de que esta función termina — borrar el archivo
 * dejaría a WhatsApp o al correo intentando adjuntar algo que ya no existe. La
 * cache la limpia Android cuando necesita espacio.
 */
export async function compartirFoto(params: {
  url: string;
  cuando: Date;
  mime?: string;
  seq: number;
}): Promise<Resultado> {
  if (!(await Sharing.isAvailableAsync())) {
    return { ok: false, motivo: 'Este teléfono no puede compartir archivos.' };
  }

  const bajada = await bajarACache(params);
  if (!bajada.ok) return asResult(bajada);

  try {
    await Sharing.shareAsync(bajada.uri, { mimeType: params.mime ?? 'image/jpeg' });
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'No pudimos compartir la foto.' };
  }
}

/** Any file to the share sheet, with its own name and the type its extension says (José 25/12: a Word from the viewer). */
export async function shareFile(params: { url: string; cuando: Date; mime?: string; seq: number; nombre: string }): Promise<Resultado> {
  if (!(await Sharing.isAvailableAsync())) {
    return { ok: false, motivo: 'Este teléfono no puede compartir archivos.' };
  }
  const bajada = await bajarACache(params);
  if (!bajada.ok) return asResult(bajada);
  const type = openableMime(params.mime, params.nombre);
  try {
    await Sharing.shareAsync(bajada.uri, type === '*/*' ? {} : { mimeType: type });
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'No pudimos compartir el archivo.' };
  }
}

/**
 * Abrir el archivo con la app que corresponda del teléfono.
 *
 * Para un PDF —o un Excel, o un zip— esto es lo correcto y no meter un visor
 * propio: el teléfono ya tiene una app que sabe abrirlo, probablemente mejor que
 * cualquier cosa que embebamos, y traer un motor de PDF pesa más que toda esta
 * app junta.
 *
 * El archivo se baja a la cache y se comparte por `content://`: pasarle a otra
 * app un `file://` de nuestro almacenamiento privado le da una ruta que no puede
 * leer, y Android lo corta con `FileUriExposedException`.
 */
export async function abrirConOtraApp(params: {
  url: string;
  cuando: Date;
  mime?: string;
  seq: number;
  nombre?: string;
}): Promise<Resultado> {
  const bajado = await bajarACache(params);
  if (!bajado.ok) return asResult(bajado);

  // José 17/11: a KML came as `application/octet-stream` and no app took it; its extension says what it is.
  const type = openableMime(params.mime, params.nombre ?? '');
  try {
    const contentUri = await FileSystem.getContentUriAsync(bajado.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      // FLAG_GRANT_READ_URI_PERMISSION: sin esto la otra app recibe la URI y no
      // tiene permiso para leerla.
      flags: 1,
      type,
    });
    return { ok: true };
  } catch {
    // No installed app opens it: the share sheet still lets the person keep it (Drive, Files) or send it.
    try {
      await Sharing.shareAsync(bajado.uri, type === '*/*' ? {} : { mimeType: type });
      return { ok: true };
    } catch {
      return { ok: false, motivo: 'No hay ninguna app para abrir este archivo.' };
    }
  }
}
