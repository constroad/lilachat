import type { DispatchDesk } from '@lilachat/shared';

/**
 * The plant's photos and videos still going up, whoever opened them: Android keeps the app alive in the back while
 * there is one, like every other upload (`useUploadHold`). The ones that failed wait for signal and hold nothing.
 */
type Uploading = Pick<DispatchDesk, 'subscribe' | 'snapshot'>;
const going = new Map<Uploading, number>();
const listeners = new Set<() => void>();

export const deskUploadsCount = (): number => [...going.values()].reduce((sum, count) => sum + count, 0);

export function subscribeDeskUploads(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function watchDeskUploads<Desk extends Uploading>(desk: Desk): Desk {
  desk.subscribe(() => {
    const count = desk.snapshot().uploads.filter((one) => !one.failed).length;
    if (count === (going.get(desk) ?? 0)) return;
    if (count) going.set(desk, count);
    else going.delete(desk);
    listeners.forEach((listener) => listener());
  });
  return desk;
}
