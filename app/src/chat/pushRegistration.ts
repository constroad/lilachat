import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { marcarPreguntado, queHacerConElPermiso, yaSePregunto } from '../ui/permisos';
import { useAlVolver } from '../ui/useAlVolver';
import { CAPACIDAD_LLAMADA_NATIVA, GROUP_CALL_NATIVE_CAPABILITY, READ_NOTICE_CAPABILITY, REMINDER_NATIVE_CAPABILITY, CAPACIDAD_MENSAJE_NATIVO } from '@lilachat/shared';
import { llamadaNativa } from '../../modules/llamada-entrante/src';
import { pushTokenSendDue, type PushStatus, type SentPushToken } from './pushTokenSend';

/**
 * Registro del token de push (F4).
 *
 * Dos reglas que evitan el fallo clásico de esta pieza:
 *
 * 1. **El permiso se pide TARDE**, no al abrir la app por primera vez. Pedirlo
 *    antes de que la persona vea un solo mensaje se contesta que no, y en
 *    Android reabrir ese diálogo es imposible: hay que ir a Ajustes. Se llama
 *    once there is a session and the app is on screen, in Personal or a space.
 * 2. **Un permiso negado NO es un error.** La app funciona igual con la
 *    pantalla abierta; simplemente no avisa con el teléfono guardado. No se
 *    reintenta ni se molesta.
 */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';

let lastSent: SentPushToken | null = null;
let status: PushStatus | null = null;

/** What happened to this phone's registration, for Diagnóstico. */
export const pushStatus = (): PushStatus | null => status;

export async function registerPushToken(jwt: string): Promise<'ok' | 'denied' | 'unsupported'> {
  /**
   * **No se descarta el emulador de antemano** (27/08/2026).
   *
   * Antes había acá un `if (!Device.isDevice) return 'unsupported'`. La
   * intención era buena —un emulador pelado no entrega token— pero la
   * consecuencia era que **FCM no se podía probar en ningún lado**: en el
   * emulador se rendía sin intentar, y en un teléfono real no hay forma de
   * depurar. Un emulador CON Google Play sí entrega token, y este lo tiene.
   *
   * El `try/catch` de abajo ya cubre el caso de que no se pueda: se intenta y se
   * degrada, en vez de adivinar por el tipo de aparato.
   */
  // Se pregunta UNA vez (nunca preguntado); después de un «no» no se insiste
  // en cada arranque — se activa desde los ajustes del teléfono (FL8).
  const existing = await Notifications.getPermissionsAsync();
  const decision = queHacerConElPermiso({
    concedido: existing.granted,
    puedePreguntar: existing.canAskAgain,
    yaSePregunto: await yaSePregunto('notificaciones'),
    loPidioLaPersona: false,
  });
  if (decision === 'pedir') await marcarPreguntado('notificaciones');
  const granted = decision === 'usar' || (decision === 'pedir' && (await Notifications.requestPermissionsAsync()).granted);
  if (!granted) {
    status = { kind: 'denied', at: Date.now() };
    return 'denied';
  }

  try {
    const token = await Notifications.getDevicePushTokenAsync();
    const pushToken = String(token.data ?? '');
    if (!pushToken) return 'unsupported';
    if (!pushTokenSendDue(lastSent, pushToken, jwt, Date.now())) return 'ok';

    const response = await fetch(`${BASE_URL}/api/chats/push-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      // FL8.1: con el módulo nativo, las llamadas llegan solo-datos y se
      // dibujan a pantalla completa. Sin él, el server manda la notificación
      // común de siempre.
      // FL8.2: también los mensajes, para acusar la entrega con la app cerrada.
      body: JSON.stringify({
        pushToken,
        capacidades: llamadaNativa.disponible() ? [CAPACIDAD_LLAMADA_NATIVA, CAPACIDAD_MENSAJE_NATIVO, GROUP_CALL_NATIVE_CAPABILITY, ...(llamadaNativa.canRingReminders() ? [REMINDER_NATIVE_CAPABILITY] : []), ...(llamadaNativa.canClearReadNotices() ? [READ_NOTICE_CAPABILITY] : [])] : [],
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      status = { kind: 'refused', at: Date.now(), status: response.status };
      return 'unsupported';
    }
    lastSent = { token: pushToken, jwt, at: Date.now() };
    status = { kind: 'sent', at: lastSent.at };
    return 'ok';
  } catch (error) {
    // Sin proyecto de Firebase, `getDevicePushTokenAsync` lanza. Es config
    // faltante, no un bug de la app: se dice y se sigue.
    console.warn('[push] no se pudo registrar el token:', error);
    status = { kind: 'failed', at: Date.now() };
    return 'unsupported';
  }
}

/**
 * Keeps this phone reachable, in Personal and inside a space (José 05/11). It
 * lived in the personal chat list, which a space replaces: whoever entered
 * straight into a space was never asked for the permission nor registered, and
 * a token Firebase rotated stayed dead on the server. So: on entering and on
 * each return to the app, which also catches a rotation. Never with
 * `addPushTokenListener`: reading the token fires it, and that looped 600 times
 * a second (OTA 911f561c, 05/11).
 */
export function usePushRegistration(jwt: string): void {
  useEffect(() => {
    configureNotificationHandler();
    void registerPushToken(jwt);
  }, [jwt]);
  useAlVolver(true, () => void registerPushToken(jwt));
}

/**
 * Cómo se muestra una notificación con la app ABIERTA: **suena pero no asoma**.
 * El chat ya está en pantalla y el mensaje llegó por el socket, así que un banner
 * encima sería el mismo aviso dos veces —por eso `shouldShowBanner: false`—, pero
 * el TONO sí se quiere (José, como WhatsApp: que se oiga aunque estés en la app).
 * `shouldPlaySound: true` hace sonar el canal, y Android respeta el modo del
 * teléfono: tono en normal, vibración en modo vibrador, nada en silencio.
 */
export function configureNotificationHandler(): void {
  Notifications.setNotificationHandler({
    // Un recordatorio o un evento de la agenda SÍ muestra banner con la app
    // abierta (17/10/2026): es una alarma que la persona puso, no un mensaje
    // que ya está viendo en la pantalla del chat.
    handleNotification: async (notificacion) => {
      const esAgenda = notificacion.request.content.data?.tipo === 'agenda';
      // Someone asking to come into a space is on no screen of a chat either (José 16/12).
      const isRequest = notificacion.request.content.data?.tipo === 'solicitud';
      return { shouldShowBanner: esAgenda || isRequest, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };
    },
  });
}
