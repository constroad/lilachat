/**
 * Text for the open chat's field from elsewhere on the screen, as the web's: Dali's quick replies (IA link 346) write
 * their answer there and never send. Only one chat is on screen at a time.
 */
const listeners = new Set<(text: string) => void>();

export function insertIntoComposer(text: string): void {
  listeners.forEach((listener) => listener(text));
}

export function subscribeComposerInserts(listener: (text: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
