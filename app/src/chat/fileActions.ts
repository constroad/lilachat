import { ToastAndroid } from 'react-native';
import { nombreLimpio } from './archivoDescargado';
import { abrirConOtraApp } from './guardarYCompartir';
import { saveToDownloads } from './saveToDownloads';
import { Alert } from '../ui/ask/alert';

/** A file of a message: where it lives, when it came, its type and its own name. */
export type ChatFile = { url: string; cuando: Date; mime?: string; seq: number; nombre?: string };

/**
 * Every «Descargar» of Obrix (José 25/12): the file goes to the phone's Downloads with its own name and the phone
 * says so. It used to hand the link to the browser, which on José's Samsung opened a viewer instead of saving it.
 * Chat files, Despachos' photos, a Drive's files, the client's PDF and the map's KMZ all come through here.
 */
export async function downloadToPhone(file: ChatFile, onError: (reason: string) => void): Promise<void> {
  ToastAndroid.show('Descargando…', ToastAndroid.SHORT);
  const saved = await saveToDownloads(file);
  if (saved.ok) ToastAndroid.show(`Guardado en Descargas: ${saved.name}`, ToastAndroid.LONG);
  else if ('reason' in saved) onError(saved.reason);
}

/**
 * A file's two ways out (José 17/11: «no podemos descargar el archivo»): open it with an app of the phone, or
 * download it with its own name. Errors go to the chat's line.
 */
export function offerFileActions(file: ChatFile, onError: (reason: string) => void): void {
  Alert.alert(file.nombre ? nombreLimpio(file.nombre) : 'Archivo', undefined, [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Abrir', onPress: () => void abrirConOtraApp(file).then((done) => (done.ok ? undefined : onError(done.motivo))) },
    { text: 'Descargar', onPress: () => void downloadToPhone(file, onError) },
  ]);
}
