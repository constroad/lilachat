/**
 * El porcentaje que se muestra al subir un archivo. Motor PURO.
 *
 * José, 27/08/2026, mandando una foto: «encima sale 199%, qué asco».
 *
 * Tenía razón y el número no era un detalle cosmético: **199 % es una barra que
 * miente**, y una barra que miente es peor que no tener barra — deja de servir
 * para saber cuánto falta.
 *
 * El origen es que `XMLHttpRequest.upload` en React Native reporta un `loaded`
 * que no se corresponde con el `total` que informa: en un multipart el archivo
 * se contabiliza además de la envoltura, así que la razón se pasa de 1. En vez
 * de adivinar la fórmula del bindeo nativo —que cambia entre versiones— se
 * ACOTA: el progreso de algo que sube está entre 0 y 100, siempre, y eso es
 * cierto sin importar cómo lo cuente la plataforma.
 */
export function porcentajeDeSubida(razon: number): number {
  // `NaN` e `Infinity` salen de un `total` en cero: el archivo todavía no se
  // midió. Eso NO es estar terminado, así que se muestra 0 y no 100 — decir 100
  // sin saberlo es la misma mentira que el 199 %.
  if (!Number.isFinite(razon) || razon <= 0) return 0;
  return Math.min(100, Math.round(razon * 100));
}

/** How many times React Native counts each byte (`ProgressRequestBody`: once per byte and again per block). */
const TIMES_COUNTED = 2;

/**
 * What really went up of a piece, from what React Native's XHR reports. With
 * the double count a light video looked whole with half of its first piece
 * sent, and the × that calls it off went away (17/12).
 */
export const bytesSentByPhone = (reported: number, pieceBytes: number): number => Math.min(reported / TIMES_COUNTED, pieceBytes);

/**
 * El texto de la etiqueta.
 *
 * Al llegar a 100 no dice «100 %» sino que cambia de frase: los últimos bytes
 * llegan mucho antes de que el server responda, así que un «100 %» quieto
 * durante segundos se lee como colgado. Es el mismo motivo por el que WhatsApp
 * cambia a un círculo giratorio al final.
 */
export function textoDeSubida(razon: number): string {
  const porcentaje = porcentajeDeSubida(razon);
  return porcentaje >= 100 ? 'Procesando…' : `Enviando… ${porcentaje}%`;
}

/** La etiqueta de un archivo en la cola: fallido no gira ni dice «Enviando…». */
export function etiquetaDeSubida(params: { razon: number; fallido: boolean }): { texto: string; girando: boolean } {
  if (params.fallido) return { texto: 'No se envió', girando: false };
  return { texto: textoDeSubida(params.razon), girando: true };
}

/** Cuánto tiene que avanzar para volver a dibujar: ~25 avisos por archivo. */
const PASO_VISIBLE = 0.04;

/**
 * ¿Vale redibujar por este avance? (FL12, §49 #11). El XHR avisa muchas veces
 * por segundo y cada aviso redibujaba la pantalla: se avisa el primero, cada
 * paso visible y el final.
 */
export function valeAvisarProgreso(avisado: number | null, ahora: number): boolean {
  if (avisado === null || ahora >= 1) return true;
  return ahora - avisado >= PASO_VISIBLE;
}

/**
 * El anillo sobre la foto que sube (auditoría 19/10), como WhatsApp: la
 * fracción del círculo, y gira mientras no hay medida o ya llegó todo y el
 * server procesa —un círculo lleno y quieto se lee como colgado—.
 */
export function anilloDeSubida(razon: number): { fraccion: number; girando: boolean } {
  const porcentaje = porcentajeDeSubida(razon);
  return { fraccion: porcentaje / 100, girando: porcentaje === 0 || porcentaje >= 100 };
}
