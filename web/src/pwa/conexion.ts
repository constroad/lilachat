import { useEffect, useState } from 'react';

/** Un corte más corto que esto es una reconexión: no merece un cartel. */
export const GRACIA_SIN_SOCKET_MS = 5000;

/**
 * Whether «Sin conexión» shows: with no network, at once; with a network but no socket, after the grace.
 * Coming back to the app starts the count again: while it was behind, the phone cut the socket and stopped its
 * clock, so the notice showed at once over a connection that was already returning (José 16/12).
 */
export function showsOffline(p: { enLinea: boolean; socketConectado: boolean; sinSocketDesdeMs: number | null; ahora: number; volvioMs?: number | null }): boolean {
  if (p.volvioMs != null && p.ahora - p.volvioMs < GRACIA_SIN_SOCKET_MS) return false;
  if (!p.enLinea) return true;
  if (p.socketConectado || p.sinSocketDesdeMs === null) return false;
  return p.ahora - p.sinSocketDesdeMs >= GRACIA_SIN_SOCKET_MS;
}

/**
 * «Sin conexión. Lo que escribas se enviará al volver.» (W4). Sigue a la red
 * del navegador y al socket; no hace polling: un solo temporizador al cortarse.
 */
export function useSinConexion(socketConectado: boolean, haySesion: boolean): boolean {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine);
  const [sinSocketDesde, setSinSocketDesde] = useState<number | null>(null);
  const [volvio, setVolvio] = useState<number | null>(null);
  const [, refrescar] = useState(0);

  useEffect(() => {
    const cambiar = () => setEnLinea(navigator.onLine);
    window.addEventListener('online', cambiar);
    window.addEventListener('offline', cambiar);
    return () => {
      window.removeEventListener('online', cambiar);
      window.removeEventListener('offline', cambiar);
    };
  }, []);

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(espera);
      setVolvio(Date.now());
      espera = setTimeout(() => refrescar((n) => n + 1), GRACIA_SIN_SOCKET_MS);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(espera);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  useEffect(() => {
    if (socketConectado || !haySesion) return setSinSocketDesde(null);
    setSinSocketDesde(Date.now());
    const espera = setTimeout(() => refrescar((n) => n + 1), GRACIA_SIN_SOCKET_MS);
    return () => clearTimeout(espera);
  }, [socketConectado, haySesion]);

  return showsOffline({ enLinea, socketConectado: socketConectado || !haySesion, sinSocketDesdeMs: sinSocketDesde, ahora: Date.now(), volvioMs: volvio });
}
