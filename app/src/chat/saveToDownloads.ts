import { Directory, File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { downloadNameOf, freeNameIn } from './downloadName';
import { openableMime } from './archivoDescargado';

/**
 * «Descargar» keeps the file in the phone's Downloads, with its own name (José 25/12).
 *
 * Before, the link went to the phone's browser and the browser decided: on José's Samsung it opened the file in
 * a viewer and never saved it. Now Obrix downloads the bytes itself and writes them into Downloads: since
 * Android 11 an app may create its own files there with no permission. Where that is refused (an older phone),
 * the system's «Guardar» screen opens in Downloads with the name filled in.
 *
 * **Never throws**: a download that fails in silence reads as a tap the app ignored.
 */

export type ChatFileToSave = { url: string; cuando: Date; mime?: string; seq: number; nombre?: string };
export type SavedFile = { ok: true; name: string } | { ok: false; cancelled: true } | { ok: false; reason: string };

/** The phone's shared Downloads folder, the one «Mis archivos › Descargas» shows. */
const PHONE_DOWNLOADS = 'file:///storage/emulated/0/Download/';
const RESULT_OK = -1;

export async function saveToDownloads(file: ChatFileToSave): Promise<SavedFile> {
  const name = downloadNameOf(file);
  const copy = await workingCopyOf(file);
  if (!copy) return { ok: false, reason: 'No pudimos descargar el archivo. Revisa la señal.' };
  try {
    const savedAs = await writeIntoDownloads(copy, name);
    if (savedAs) return { ok: true, name: savedAs };
    return await saveWithSystemScreen(copy, name, openableMime(file.mime, name));
  } finally {
    forget(copy);
  }
}

/** The bytes on the phone, in the cache. A secret chat's file is already decrypted on the phone: it is copied. */
async function workingCopyOf(file: ChatFileToSave): Promise<File | null> {
  try {
    const folder = new Directory(Paths.cache, 'descargas');
    if (!folder.exists) folder.create({ intermediates: true });
    const copy = new File(folder, `${file.seq}-${Date.now()}`);
    if (file.url.startsWith('file:')) {
      await new File(file.url).copy(copy);
      return copy;
    }
    return await File.downloadFileAsync(file.url, copy, { idempotent: true });
  } catch {
    return null;
  }
}

/**
 * Straight into Downloads, under a name nobody there has yet. Null when this phone does not allow it.
 * `copy` is asynchronous on the phone (E2E 25/12: not awaited, the working copy was gone before it was copied).
 */
async function writeIntoDownloads(copy: File, name: string): Promise<string | null> {
  try {
    const downloads = new Directory(PHONE_DOWNLOADS);
    const taken = new Set(downloads.list().map((entry) => entry.name));
    const free = freeNameIn(taken, name);
    const target = downloads.createFile(free, null);
    await copy.copy(target, { overwrite: true });
    return free;
  } catch {
    return null;
  }
}

/** The system's «Guardar» screen (ACTION_CREATE_DOCUMENT): the person confirms where, with the name filled in. */
async function saveWithSystemScreen(copy: File, name: string, type: string): Promise<SavedFile> {
  try {
    const picked = await IntentLauncher.startActivityAsync('android.intent.action.CREATE_DOCUMENT', {
      category: 'android.intent.category.OPENABLE',
      type,
      extra: { 'android.intent.extra.TITLE': name },
    });
    if (picked.resultCode !== RESULT_OK || !picked.data) return { ok: false, cancelled: true };
    new File(picked.data).write(await copy.bytes());
    return { ok: true, name };
  } catch {
    return { ok: false, reason: 'No pudimos guardar el archivo en Descargas.' };
  }
}

function forget(copy: File): void {
  try {
    copy.delete();
  } catch {
    // The cache is the system's to clean: a copy left behind is not worth an error.
  }
}
