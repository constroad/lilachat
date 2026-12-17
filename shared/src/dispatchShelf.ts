import type { ShotMoment } from './unitMoments.js';

/**
 * The photos of the dispatches still on the device (José 16/12: no photo of a load is lost for lack of signal).
 * An index by space: the file itself is the device's. PURE; each platform reads and writes its own.
 */
export type ShelfEntry<Source> = { id: string; spaceId: string; dispatchId: string; thermometer: boolean; /** Which of the truck's photos it is; those kept before 17/12 have none. */ moment?: ShotMoment; keptAt: number; source: Source };

/** Older than this, the load was closed long ago: it would only fail every time. */
const KEPT_MS = 7 * 24 * 60 * 60_000;

export const shelved = <Source>(entries: readonly ShelfEntry<Source>[], entry: ShelfEntry<Source>): ShelfEntry<Source>[] => [...entries.filter((one) => one.id !== entry.id), entry];

/** Those of this space still worth sending, and the ones to delete with their files. */
export function shelfOf<Source>(entries: readonly ShelfEntry<Source>[], spaceId: string, now: number): { waiting: ShelfEntry<Source>[]; expired: ShelfEntry<Source>[] } {
  const fresh = (entry: ShelfEntry<Source>) => now - entry.keptAt < KEPT_MS;
  return { waiting: entries.filter((entry) => fresh(entry) && entry.spaceId === spaceId), expired: entries.filter((entry) => !fresh(entry)) };
}

/** «Quedan 2 fotos por subir», for the queue: the unit may not be on today's list. */
export function leftToSendLine(uploads: readonly { failed?: string; kind: 'photo' | 'video' }[]): string | null {
  const left = uploads.filter((one) => one.failed);
  if (!left.length) return null;
  const noun = left.some((one) => one.kind === 'video') ? 'archivo' : 'foto';
  return left.length === 1 ? `Queda 1 ${noun} por subir` : `Quedan ${left.length} ${noun}s por subir`;
}
