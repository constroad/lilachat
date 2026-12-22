import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useAlVolver } from '../ui/useAlVolver';
import { CAPACIDAD_LLAMADA_NATIVA, GROUP_CALL_NATIVE_CAPABILITY, READ_NOTICE_CAPABILITY, REMINDER_NATIVE_CAPABILITY, CAPACIDAD_MENSAJE_NATIVO } from '@lilachat/shared';
import { llamadaNativa } from '../../modules/llamada-entrante/src';
import { notificationPermissionStep, onePerSession, pushTokenSendDue, type PushStatus, type SentPushToken } from './pushTokenSend';
import { pushReportDue } from './pushOffNotice';
import { registrarError } from '../diagnostico/diagnostico';

/**
 * Registro del token de push (F4).
 *
 * Dos reglas que evitan el fallo clásico de esta pieza:
 *
 * 1. **El permiso se pide TARDE**, no al abrir la app por primera vez. Pedirlo
 *    antes de que la persona vea un solo mensaje se contesta que no, y en
 *    Android reabrir ese diálogo es imposible: hay que ir a Ajustes. Se llama
 *    once there is a session and the app is on screen, in Personal or a space.
 * 2. **A denied permission is NOT an error.** The app works the same with the
 *    screen open; it just cannot notify with the phone put away. Since 22/12 it
 *    is asked again on the next start while Android still shows its dialog
 *    (twice), and the Chats band says the phone is mute.
 */
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';

let lastSent: SentPushToken | null = null;
let status: PushStatus | null = null;
const listeners = new Set<(next: PushStatus | null) => void>();
let markFirstDone: () => void = () => undefined;
/**
 * Settled once the first registration of this run has its answer (22/12): the contacts dialog waits for it at start, so
 * the notifications one is not queued behind it and shown later over the profile form.
 */
export const firstPushAskSettled: Promise<void> = new Promise((resolve) => {
  markFirstDone = resolve;
});
const REPORTED_KEY = 'lilachat.push.reported';

/** What happened to this phone's registration, for Diagnóstico and the mute-phone band. */
export const pushStatus = (): PushStatus | null => status;

/** The registration as React state: the band leaves on its own once the phone is reachable again. */
export function usePushStatus(): PushStatus | null {
  const [current, setCurrent] = useState(status);
  useEffect(() => {
    listeners.add(setCurrent);
    setCurrent(status);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  return current;
}

/**
 * Nikole (22/12): a mute phone left no trace anywhere, so «she gets nothing» could not be told apart from a server
 * bug. It goes to LilaStore's phone errors once per kind (`pushReportDue`).
 */
async function reportMutePhone(next: PushStatus, error?: unknown): Promise<void> {
  const last = await AsyncStorage.getItem(REPORTED_KEY).catch(() => null);
  if (!pushReportDue(last, next)) return;
  await AsyncStorage.setItem(REPORTED_KEY, next.kind).catch(() => undefined);
  const why = next.kind === 'denied' ? `notifications_denied canAskAgain=${next.canAskAgain}` : `push_token_failed ${error instanceof Error ? error.message : String(error ?? '')}`;
  void registrarError(new Error(why), 'push');
}

function setStatus(next: PushStatus, error?: unknown): void {
  status = next;
  for (const listener of listeners) listener(next);
  if (next.kind === 'sent') void AsyncStorage.removeItem(REPORTED_KEY).catch(() => undefined);
  else void reportMutePhone(next, error);
}

const registerOncePerSession = onePerSession((jwt: string) => registerOnce(jwt).finally(markFirstDone));

export function registerPushToken(jwt: string): Promise<'ok' | 'denied' | 'unsupported'> {
  return registerOncePerSession(jwt);
}

async function registerOnce(jwt: string): Promise<'ok' | 'denied' | 'unsupported'> {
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
  // Android decides how many times its dialog shows (twice); then «Abrir ajustes» on the band (22/12).
  const existing = await Notifications.getPermissionsAsync();
  const step = notificationPermissionStep(existing);
  const answer = step === 'ask' ? await Notifications.requestPermissionsAsync() : existing;
  if (!answer.granted) {
    setStatus({ kind: 'denied', at: Date.now(), canAskAgain: answer.canAskAgain });
    return 'denied';
  }

  try {
    const token = await Notifications.getDevicePushTokenAsync();
    const pushToken = String(token.data ?? '');
    if (!pushToken) {
      setStatus({ kind: 'failed', at: Date.now() }, new Error('empty token'));
      return 'unsupported';
    }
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
      setStatus({ kind: 'refused', at: Date.now(), status: response.status });
      return 'unsupported';
    }
    lastSent = { token: pushToken, jwt, at: Date.now() };
    setStatus({ kind: 'sent', at: lastSent.at });
    return 'ok';
  } catch (error) {
    // Sin proyecto de Firebase, `getDevicePushTokenAsync` lanza. Es config
    // faltante, no un bug de la app: se dice y se sigue.
    console.warn('[push] no se pudo registrar el token:', error);
    setStatus({ kind: 'failed', at: Date.now() }, error);
    return 'unsupported';
  }
}

/**
 * «Activar» on the mute-phone band (22/12): asks when Android still shows its dialog, otherwise opens this app's
 * settings. Coming back from them is a return to the app, and `usePushRegistration` registers again on its own.
 */
export async function enablePushNotices(jwt: string): Promise<void> {
  const current = await Notifications.getPermissionsAsync();
  if (!current.granted && !current.canAskAgain) {
    await Linking.openSettings();
    return;
  }
  if (!current.granted) {
    const answer = await Notifications.requestPermissionsAsync();
    if (!answer.granted) {
      setStatus({ kind: 'denied', at: Date.now(), canAskAgain: answer.canAskAgain });
      // Expo may still say «can ask» for a blocked permission; Android then answers without a dialog. The person
      // tapped «Activar»: the same tap lands in the settings instead of doing nothing (E2E 22/12).
      if (!answer.canAskAgain) await Linking.openSettings();
      return;
    }
  }
  await registerPushToken(jwt);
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
