/**
 * The file «Abrir» or «Compartir» is bringing to the phone (José 25/12: «demora una vida» with nothing on screen
 * before the app chooser). One at a time: a newer one replaces the older on screen. PURE store; `FileOpeningHost`
 * draws it.
 */
export type FileOpening = { id: number; name: string; fraction: number | null; cancel: () => void };

/** A copy already on the phone opens before this: the card would only flash. */
export const OPENING_SHOW_AFTER_MS = 250;
const PERCENT_STEPS = 100;

type Listener = () => void;
const listeners = new Set<Listener>();
let shown: FileOpening | null = null;
let nextId = 1;

const announce = () => listeners.forEach((listener) => listener());

/** How much came, from 0 to 1; `null` when the server did not say the size. */
export function openingPercentOf(written: number, expected: number): number | null {
  if (!(expected > 0)) return null;
  return Math.min(1, written / expected);
}

export const fileOpening = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  current: (): FileOpening | null => shown,
  begin(name: string, cancel: () => void): number {
    const id = nextId++;
    shown = { id, name, fraction: null, cancel };
    announce();
    return id;
  },
  /** Redraws only when the whole percent changes: a download reports many times a second. */
  progress(id: number, fraction: number | null): void {
    if (shown?.id !== id) return;
    const step = (value: number | null) => (value === null ? null : Math.floor(value * PERCENT_STEPS));
    if (step(shown.fraction) === step(fraction)) return;
    shown = { ...shown, fraction };
    announce();
  },
  end(id: number): void {
    if (shown?.id !== id) return;
    shown = null;
    announce();
  },
  cancelCurrent(): void {
    const cancelled = shown;
    if (!cancelled) return;
    shown = null;
    announce();
    cancelled.cancel();
  },
  reset(): void {
    shown = null;
    listeners.clear();
  },
};
