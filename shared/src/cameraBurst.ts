/**
 * The camera that stays open (José 17/12: «¿cómo tomo otra foto?»): each shot goes to whoever asked at once, the
 * thumbnail counts them and «Listo» closes. The APK and the web draw it; what it says and keeps is decided here. PURE.
 */
/** `kept`: on the phone without signal; it goes by itself when the signal is back. */
export type BurstState = 'sending' | 'sent' | 'kept' | 'failed';
export type BurstShot = { key: string; uri: string; video: boolean; state: BurstState };

/** What the asker gives back for a shot: how it went, and how to take it back. */
export type BurstReceipt = { sent: Promise<boolean | 'kept'>; remove?: () => void };

export const addShot = (shots: readonly BurstShot[], shot: Omit<BurstShot, 'state'>): BurstShot[] => [...shots, { ...shot, state: 'sending' }];
const settled = (sent: boolean | 'kept'): BurstState => (sent === 'kept' ? 'kept' : sent ? 'sent' : 'failed');
export const settleShot = (shots: readonly BurstShot[], key: string, sent: boolean | 'kept'): BurstShot[] => shots.map((shot) => (shot.key === key ? { ...shot, state: settled(sent) } : shot));
export const dropShot = (shots: readonly BurstShot[], key: string): BurstShot[] => shots.filter((shot) => shot.key !== key);
/** With `max`, how many more fit; the shutter rests at zero. */
export const roomLeft = (shots: readonly BurstShot[], max?: number): number => (max === undefined ? Number.POSITIVE_INFINITY : Math.max(0, max - shots.length));

function countOf(shots: readonly BurstShot[]): string {
  const videos = shots.filter((shot) => shot.video).length;
  if (!videos) return shots.length === 1 ? '1 foto' : `${shots.length} fotos`;
  if (videos === shots.length) return videos === 1 ? '1 video' : `${videos} videos`;
  return `${shots.length} archivos`;
}

/** The button that closes the camera: «Cancelar» with nothing taken, «Listo · 3 fotos» after. */
export const doneLabel = (shots: readonly BurstShot[]): string => (shots.length ? `Listo · ${countOf(shots)}` : 'Cancelar');
export const takenLabel = (shots: readonly BurstShot[]): string => `Ver lo que tomaste: ${countOf(shots)}`;

/** The line over the shutter; null when there is nothing to say. */
export function burstHint(shots: readonly BurstShot[], max?: number): string | null {
  if (!shots.length) return null;
  if (shots.some((shot) => shot.state === 'failed')) return 'Una no subió. Ábrelas para verla';
  if (shots.some((shot) => shot.state === 'kept')) return 'Sin señal: se suben solas al volver';
  if (roomLeft(shots, max) === 0) return `Ya están las ${shots.length}`;
  return shots.some((shot) => shot.state === 'sending') ? 'Se suben solas, puedes seguir' : 'Ya subieron, puedes tomar otra';
}
