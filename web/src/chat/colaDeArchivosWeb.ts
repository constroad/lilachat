import { crearColaDeArchivos, type OpcionesDePreparar, type Preparado } from './colaDeArchivos';
import { medidasDeImagen } from './EnviarArchivos';
import { subirArchivo } from './mediaUpload';
import { makeLighterVideo } from './lighterVideo';
import { shrinkPhotoBlob } from './shrinkPhoto';
import { stampOfFile } from './camera/shotStamp';
import { dropFile, keepFile } from './unsentFiles';

/** El JWT vigente: se renueva en memoria y la cola lo lee al subir. */
let jwtVigente = '';
export function usarJwtParaSubir(jwt: string): void {
  jwtVigente = jwt;
}

/**
 * The photo with Portal's standard (`shrinkPhotoBlob`, 28/10) and the video at
 * the server's size (`makeLighterVideo`, 17/12), the SAME rules as the app.
 * With «HD», a light one, a browser that cannot or a failure, the original.
 */
async function preparar(archivo: File, { hd, takenUp, onShare, signal }: OpcionesDePreparar): Promise<Preparado> {
  const original = async () => ({ archivo: archivo as Blob, nombre: archivo.name, mime: archivo.type, ...(await medidasDeImagen(archivo)) });
  // A shot of the camera goes whole with its stamp: the server shrinks it once while it burns it (as from the APK).
  if (stampOfFile(archivo)) return original();
  const video = await makeLighterVideo(archivo, archivo.name, { hd: hd || takenUp, onShare, signal });
  if (video) return { archivo: video.blob, nombre: video.name, mime: video.mime, width: video.width, height: video.height, durationMs: video.durationMs };
  const shrunk = await shrinkPhotoBlob(archivo, archivo.name, { hd });
  return shrunk.blob === archivo ? original() : { archivo: shrunk.blob, nombre: shrunk.name, mime: shrunk.mime, width: shrunk.width, height: shrunk.height };
}

/** La cola de la pestaña: una sola para todos los chats. */
export const colaDeArchivosWeb = crearColaDeArchivos({
  subir: (datos) => subirArchivo({ ...datos, jwt: jwtVigente, mime: datos.archivo.type || 'application/octet-stream' }),
  preparar,
  crearVista: (archivo) => URL.createObjectURL(archivo),
  revocarVista: (url) => URL.revokeObjectURL(url),
  uuid: () => crypto.randomUUID(),
  ahora: () => new Date().toISOString(),
  guardar: keepFile,
  soltar: dropFile,
});
