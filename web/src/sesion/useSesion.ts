import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
/** Sin sesión viva, cada cuánto se vuelve a probar (solo con la pestaña al frente). */
const REINTENTO_DE_SESION_MS = 15_000;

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
    forgetDrafts();
    if (userId) void borrarBaseDe(userId);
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
      const renovado = await refreshSession(secretoViejo);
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

  // Sin sesión viva (sin red, o el server no contestaba): se reintenta al
  // volver la red o la pestaña, y cada tanto mientras falte (W4). Sin esto, si
  // volvía el SERVER y no la red, nada avisaba y quedaba «Sin conexión».
  useEffect(() => {
    if (!perfil || jwt) return;
    const reintentar = () => {
      if (document.visibilityState === 'visible') void renovar();
    };
    const reloj = setInterval(reintentar, REINTENTO_DE_SESION_MS);
    window.addEventListener('online', reintentar);
    document.addEventListener('visibilitychange', reintentar);
    return () => {
      clearInterval(reloj);
      window.removeEventListener('online', reintentar);
      document.removeEventListener('visibilitychange', reintentar);
    };
  }, [perfil, jwt, renovar]);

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
