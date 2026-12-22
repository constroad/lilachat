/**
 * The rules of one recording (22/12: «Video recording failed: Unknown error» from a phone). CameraX finishes a
 * recording stopped before its first frames with no data and no cause, which expo-camera reports as «Unknown error»:
 * a stop that comes too early waits for the shortest video, and a failure says what happened in words. PURE.
 */
export const SHORTEST_VIDEO_MS = 1500;

/** How long a stop asked now still waits: zero once the shortest video is there. */
export const stopWaitMs = (startedAt: number, now: number): number => Math.max(0, startedAt + SHORTEST_VIDEO_MS - now);

const EMPTY = 'El video salió vacío. Graba al menos dos segundos.';
const NO_MICROPHONE = 'Obrix necesita el micrófono para grabar con sonido. Quita «Sonido» o dale permiso.';
const FAILED = 'No se pudo grabar el video. Inténtalo de nuevo.';

/** What the person reads when a recording fails; `report`: worth an alert (not a person who denied the microphone). */
export function videoFailureOf(error: unknown): { message: string; report: boolean } {
  const text = error instanceof Error ? error.message : String(error ?? '');
  if (/RECORD_AUDIO|microphone|micr[oó]fono/i.test(text)) return { message: NO_MICROPHONE, report: false };
  if (/unknown error|no valid data/i.test(text)) return { message: EMPTY, report: true };
  return { message: FAILED, report: true };
}
