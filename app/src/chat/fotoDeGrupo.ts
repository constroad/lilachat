import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { openCamera } from './camara/cameraRequests';
import { shrinkPhotoFile } from './shrinkPhoto';
import { subirPorXhr } from './subidaXhr';
import { Alert } from '../ui/ask/alert';

/**
 * Elegir y subir una foto redonda: la del grupo o la del perfil (FL9).
 *
 * Vive fuera de la pantalla porque son dos cosas que no dibujan nada: pedir la
 * foto y mandarla. Dentro del componente engordaban el archivo y no se podían
 * mirar por separado.
 */
/**
 * **La foto del grupo se RECORTA antes de mandarse.**
 *
 * José, 30/08/2026: «no hay opción de hacer crop de la imagen y centrarla». Se
 * subía la foto entera y el avatar es un círculo, así que una foto apaisada
 * quedaba recortada por el medio a criterio de nadie — la cara afuera y el
 * fondo adentro.
 * From the gallery, `allowsEditing` opens the system's crop; from Obrix's camera (17/12), ours.
 * `aspect` is square because the target is a circle.
 *
 * La calidad baja a 0.9 solo acá: un avatar de 96 px no necesita el original de
 * 12 MP, y el recorte ya reencoda igual.
 */
/** Una foto de pocos MB con señal mala: dos minutos antes de rendirse. */
const TIEMPO_DE_SUBIDA_MS = 120_000;

/** `quality: 1`: the crop untouched; `shrinkPhotoFile` makes it lighter once, before it goes up (28/10). */
const OPCIONES_DE_RECORTE = { quality: 1, allowsEditing: true, aspect: [1, 1] as [number, number] };

export type FotoElegida = { uri: string; nombre: string; mime: string };

export type ResultadoDeEleccion =
  | { tipo: 'foto'; foto: FotoElegida }
  | { tipo: 'cancelado' }
  | { tipo: 'sin-permiso' };

const desdeAsset = (asset: ImagePicker.ImagePickerAsset, nombrePorDefecto: string): FotoElegida => ({
  uri: asset.uri,
  nombre: asset.fileName ?? nombrePorDefecto,
  mime: asset.mimeType ?? 'image/jpeg',
});

export function elegirFotoDeGrupo(): Promise<ResultadoDeEleccion> {
  return elegirFotoRedonda({
    titulo: 'Foto del grupo',
    mensaje: 'La ven todos los que están en el grupo.',
    nombrePorDefecto: 'grupo.jpg',
  });
}

/**
 * **Cámara y galería se ofrecen POR SEPARADO.** Es la lección de Portal: un
 * selector que abre la galería cuando la persona quería la cámara se lee como
 * que la cámara no funciona.
 */
export function elegirFotoRedonda(params: {
  titulo: string;
  mensaje: string;
  /** Otra proporción para el recorte (la imagen de un recordatorio, 16:9). Cuadrado por defecto. */
  aspecto?: [number, number];
  nombrePorDefecto: string;
}): Promise<ResultadoDeEleccion> {
  const opciones = params.aspecto ? { ...OPCIONES_DE_RECORTE, aspect: params.aspecto } : OPCIONES_DE_RECORTE;
  return new Promise((resolver) => {
    Alert.alert(params.titulo, params.mensaje, [
      {
        text: 'Cámara',
        onPress: () => {
          void (async () => {
            const [width, height] = opciones.aspect;
            const shot = await openCamera({ title: params.titulo, crop: { aspect: width / height } });
            if (shot === 'denied') return resolver({ tipo: 'sin-permiso' });
            resolver(shot ? { tipo: 'foto', foto: { uri: shot.uri, nombre: params.nombrePorDefecto, mime: shot.mime } } : { tipo: 'cancelado' });
          })();
        },
      },
      {
        text: 'Galería',
        onPress: () => {
          void (async () => {
            const elegida = await ImagePicker.launchImageLibraryAsync({
              ...opciones,
              mediaTypes: ['images'],
            });
            const foto = elegida.assets?.[0];
            resolver(
              elegida.canceled || !foto
                ? { tipo: 'cancelado' }
                : { tipo: 'foto', foto: desdeAsset(foto, params.nombrePorDefecto) }
            );
          })();
        },
      },
      // `onDismiss` no existe en Android: sin este `onPress` el diálogo cerrado
      // con ATRÁS dejaría la promesa colgada para siempre.
      { text: 'Cancelar', style: 'cancel', onPress: () => resolver({ tipo: 'cancelado' }) },
    ]);
  });
}

/**
 * Mandarla.
 *
 * Va por `XMLHttpRequest` (`subirPorXhr`) y NO por `fetch`: el `fetch` de Expo
 * 57 no acepta el archivo por URI. Y no reusa el helper de mensajes porque ese
 * sube y PUBLICA un mensaje en el mismo request, que es justo lo que acá no
 * queremos — la foto del grupo no es algo que se manda al chat.
 */
export async function subirFotoDeGrupo(params: {
  baseUrl: string;
  chatId: string;
  jwt: string;
  foto: FotoElegida;
}): Promise<{ ok: true; avatarUrl?: string } | { ok: false; motivo: string }> {
  const r = await subirFotoRedonda({ url: `${params.baseUrl}/api/chats/${params.chatId}/avatar`, jwt: params.jwt, foto: params.foto });
  if (!r.ok) return r;
  const url = r.payload.avatarUrl;
  return { ok: true, avatarUrl: typeof url === 'string' ? url : undefined };
}

/** Manda una foto redonda (grupo o perfil, FL9) y devuelve lo que contestó el server. */
export async function subirFotoRedonda(params: {
  url: string;
  jwt: string;
  foto: FotoElegida;
}): Promise<{ ok: true; payload: Record<string, unknown> } | { ok: false; motivo: string }> {
  // Portal's standard (28/10): the group, profile, space and agenda photos go lighter too.
  const shrunk = await shrinkPhotoFile({ uri: params.foto.uri, mimeType: params.foto.mime, fileName: params.foto.nombre });
  const cuerpo = new FormData();
  // El archivo se adjunta por URI: el módulo nativo lo lee del disco al armar
  // el multipart, sin pasar por memoria JS.
  cuerpo.append('file', {
    uri: shrunk.uri,
    name: shrunk.fileName,
    type: shrunk.mimeType,
  } as unknown as Blob);

  const respuesta = await subirPorXhr({
    url: params.url,
    token: params.jwt,
    form: cuerpo,
    timeoutMs: TIEMPO_DE_SUBIDA_MS,
  }).finally(() => (shrunk.temporary ? FileSystem.deleteAsync(shrunk.uri, { idempotent: true }).catch(() => undefined) : undefined));
  if (respuesta.tipo === 'fallo') return { ok: false, motivo: respuesta.motivo };

  if (respuesta.status < 200 || respuesta.status >= 300) {
    const motivo = respuesta.payload.message;
    return { ok: false, motivo: typeof motivo === 'string' ? motivo : 'No se pudo cambiar la foto.' };
  }
  return { ok: true, payload: respuesta.payload };
}
