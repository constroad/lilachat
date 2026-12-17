import type { DispatchDesk, KeptUpload } from './dispatchDesk.js';
import { DISPATCH_SHORTCUT } from './plantDispatch.js';
import { limaDay } from './plantExtras.js';

/**
 * The one «Despachos» on screen. It lives apart from whoever opened it: turning the phone or changing the window's
 * width builds the chat again, and a unit half loaded must not close with it (E2E 16/12).
 */
export type DispatchPlace = { jwt: string; spaceId: string; /** From a chat's ⚡; without it, the space's. */ chatId?: string };
export type OpenDispatches = { place: DispatchPlace; desk: DispatchDesk };

let current: OpenDispatches | null = null;
const listeners = new Set<() => void>();
const change = (next: OpenDispatches | null): void => {
  current = next;
  listeners.forEach((listener) => listener());
};

export const openDispatches = (): OpenDispatches | null => current;
export const watchOpenDispatches = (listener: () => void): (() => void) => (listeners.add(listener), () => void listeners.delete(listener));
export const closeDispatches = (): void => change(null);

/**
 * The signal came back: what was chosen and the photos of these places leave by themselves, with the screen open or
 * closed (José 17/12). One pass at a time.
 */
let resuming = false;
/** With the screen closed, one desk per space and day: it remembers what already landed between passes. */
const idle = new Map<string, DispatchDesk>();
function idleDesk(place: DispatchPlace, deskFor: (place: DispatchPlace) => DispatchDesk): DispatchDesk {
  const had = idle.get(place.spaceId);
  if (had && had.state.day === limaDay(Date.now())) return had;
  const desk = deskFor(place);
  idle.set(place.spaceId, desk);
  return desk;
}
/** The signal came back in the middle of a pass: what failed at its start goes again at its end. */
let again = false;
export async function resumeDispatches(places: readonly DispatchPlace[], deskFor: (place: DispatchPlace) => DispatchDesk, keptUploads: (place: DispatchPlace) => Promise<KeptUpload[]>): Promise<void> {
  if (resuming) return void (again = true);
  resuming = true;
  try {
    for (const place of places) {
      const desk = current?.place.spaceId === place.spaceId ? current.desk : idleDesk(place, deskFor);
      await desk.load();
      await desk.retryUploads();
      await desk.resume(await keptUploads(place));
    }
  } finally {
    resuming = false;
  }
  if (!again) return;
  again = false;
  await resumeDispatches(places, deskFor, keptUploads);
}

/** For a ⚡: whether this row is «Despachos», which then opens here and never as the app's shortcut. */
export function opensDispatches(row: { kind: string; key: string }, place: DispatchPlace | null, deskFor: (place: DispatchPlace) => DispatchDesk, keptUploads: (place: DispatchPlace) => Promise<KeptUpload[]>): boolean {
  if (!place || row.kind !== 'shortcut' || row.key !== DISPATCH_SHORTCUT) return false;
  const desk = deskFor(place);
  void desk.load().then(() => keptUploads(place)).then((kept) => desk.resume(kept)).catch(() => undefined);
  change({ place, desk });
  return true;
}
