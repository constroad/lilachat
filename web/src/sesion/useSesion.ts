import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { forgetWorkMaps } from '@lilachat/shared';
import { markBoot } from '../boot/bootTrace';
import {
  borrarCredencialVieja,
  clearPerfil,
  leerSecretoViejo,
  loadPerfil,
  refreshSession,
  salirDelServer,
  savePerfil,
  type Credential,
  type Perfil,
} from '../api';
import { olvidarCache } from '../chat/cacheLocal';
import { forgetDrafts } from '../chat/chatDrafts';
import { borrarBaseDe } from '../local/baseLocal';
import { forgetKeptConditions } from '../chat/commands/keptConditions';
import { forgetDriveCaches } from '../pwa/driveCaches';

/**
 * La sesión de la web (W1 → W0 endurecida, 19/10):
 * - el perfil (sin secretos) en `localStorage`; el secreto en una cookie
 *   `HttpOnly`; el JWT solo en memoria;
 * - al abrir se renueva con la cookie; una sesión vieja se muda a la cookie;
 * - sin red se sigue SIN JWT: la pantalla sale de la base local y la cola
 *   espera; al volver la red, se renueva sola;
 * - un 401 renueva UNA vez por token (sin el freno era un bucle contra la API);
 * - cerrar sesión borra la cookie, la base local y el perfil.
 * - Logging out also forgets the drafts.
 */
/**
 * Without a live session nothing loads, so the first retries come fast (José 17/12: one failed renewal
 * cost 15 s of empty screen). After the last step it stays there: no hammering of a server that is down.
 */
const SESSION_RETRY_STEPS_MS = [1_000, 2_000, 4_000, 8_000, 15_000];
/** Spreads the browsers that lost the server in the same second (a deploy). */
const RETRY_SPREAD = 0.3;
const retryDelayOf = (attempt: number): number => {
  const step = SESSION_RETRY_STEPS_MS[Math.min(attempt, SESSION_RETRY_STEPS_MS.length - 1)]!;
  return step * (1 + Math.random() * RETRY_SPREAD);
};

export function useSesion() {
  const [perfil, setPerfil] = useState<Perfil | null>(loadPerfil);
  const [jwt, setJwt] = useState<string | null>(null);
  /** El socket espera a esto: abrirlo sin un token vivo rebota. */
  const [refrescoResuelto, setRefrescoResuelto] = useState(false);
  const refrescoIntentado = useRef<string | null>(null);

  /** Forget the session in THIS browser only. The server is not told: nothing gets unlinked. */
  const olvidarAqui = useCallback(() => {
    const userId = perfil?.userId;
    clearPerfil();
    olvidarCache({ alSalir: true });
    forgetKeptConditions();
    forgetDrafts();
    forgetWorkMaps();
    if (userId) void borrarBaseDe(userId);
    void forgetDriveCaches();
    setPerfil(null);
    setJwt(null);
  }, [perfil?.userId]);

  /**
   * «Cerrar sesión» tapped by the person: the server deletes this browser's link too.
   * ONLY this explicit action unlinks (15/12: an automatic 401 used to call it and a linked web
   * ended up unlinked by itself — José: «escaneo el QR y me cierra la otra sesión»).
   */
  const logout = useCallback(() => {
    void salirDelServer();
    olvidarAqui();
  }, [olvidarAqui]);

  /**
   * Renueva con la cookie: el JWT nuevo, o `null`; un 401 real cierra la sesión.
   * UNA renovación a la vez: quien pide mientras hay una en curso espera esa.
   */
  const renovacionEnCurso = useRef<Promise<string | null> | null>(null);
  const renovar = useCallback((): Promise<string | null> => {
    if (renovacionEnCurso.current) return renovacionEnCurso.current;
    const promesa = (async () => {
      const secretoViejo = leerSecretoViejo();
      markBoot('renewal-asked');
      const renovado = await refreshSession(secretoViejo);
      markBoot(renovado.ok ? 'renewal-ok' : 'renewal-failed');
      if (!renovado.ok) {
        // The server already refused this browser (and cleared its cookie): forget it here, unlink nothing.
        if (renovado.revocado) olvidarAqui();
        return null;
      }
      if (secretoViejo) borrarCredencialVieja();
      setJwt(renovado.jwt);
      setPerfil((actual) => {
        if (!actual) return actual;
        const siguiente = { ...actual, name: renovado.user?.name ?? actual.name };
        savePerfil(siguiente);
        return siguiente;
      });
      return renovado.jwt;
    })().finally(() => {
      renovacionEnCurso.current = null;
    });
    renovacionEnCurso.current = promesa;
    return promesa;
  }, [olvidarAqui]);

  // La caché vieja de localStorage (historial en claro) ya no se usa: se va.
  useEffect(() => {
    olvidarCache();
  }, []);

  useEffect(() => {
    // Recién entrado con el código ya hay JWT y cookie: renovar sería un pedido de más.
    if (!perfil || jwt) return;
    void renovar().finally(() => setRefrescoResuelto(true));
    // Solo al abrir y al cambiar de dispositivo: renovar en cada render sería un pedido por tecla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil?.deviceId]);

  // Without a live session (no network, or the server was not answering): it is asked again when the network
  // or the tab comes back, and by itself while it is missing (W4), since nobody tells us the SERVER is back.
  // The next retry is counted from the END of the last one, so a slow answer is never asked twice.
  useEffect(() => {
    if (!perfil || jwt) return;
    let alive = true;
    let attempt = 0;
    let clock: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (!alive) return;
      clearTimeout(clock);
      clock = setTimeout(retry, retryDelayOf(attempt));
      attempt += 1;
    };
    const retry = () => {
      if (document.visibilityState === 'visible') void renovar().then((token) => { if (!token) schedule(); }, schedule);
      else schedule();
    };
    const retryNow = () => {
      attempt = 0;
      clearTimeout(clock);
      retry();
    };
    // The opening renewal is already on its way: this waits for that same one.
    retry();
    window.addEventListener('online', retryNow);
    document.addEventListener('visibilitychange', retryNow);
    return () => {
      alive = false;
      clearTimeout(clock);
      window.removeEventListener('online', retryNow);
      document.removeEventListener('visibilitychange', retryNow);
    };
    // Only who signed in and whether there is a token: a renamed profile must not restart the steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfil?.deviceId, jwt, renovar]);

  /**
   * Un 401 de la API: renovar una vez por token o salir. Devuelve el token
   * nuevo, o `null`. Sin token todavía (abriendo, W3a) el 401 era esperable:
   * espera la renovación en curso y NO cuenta. Antes, el `null` inicial
   * coincidía con la marca y un solo 401 al abrir cerraba la sesión (y
   * desvinculaba la web).
   */
  const manejar401 = useCallback(async (): Promise<string | null> => {
    if (!jwt) return renovar();
    // A second 401 with the same token only stops this request: whether the session is really over is
    // decided by `/auth/session` (a 401 there forgets it here). It never unlinks the device.
    if (refrescoIntentado.current === jwt) return null;
    refrescoIntentado.current = jwt;
    return renovar();
  }, [jwt, renovar]);

  /** El canje del código acaba de crear el token y la cookie: no hay nada que renovar. */
  const entrar = useCallback((siguiente: Credential) => {
    const { jwt: token, ...datos } = siguiente;
    savePerfil(datos);
    setPerfil(datos);
    setJwt(token);
    setRefrescoResuelto(true);
  }, []);

  const credential = useMemo<Credential | null>(() => (perfil ? { ...perfil, jwt: jwt ?? '' } : null), [perfil, jwt]);
  return { credential, refrescoResuelto, entrar, logout, manejar401 };
}
