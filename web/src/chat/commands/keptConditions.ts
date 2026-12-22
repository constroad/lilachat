import type { ConditionsStore, KeptConditions } from '@lilachat/shared';

/** The last street and weather the server gave, for a site without signal (lilachat 22/12). One reading: never a trail. */
const KEY = 'lilachat.field-reading';

export const keptConditionsStore: ConditionsStore = {
  async read(): Promise<KeptConditions | null> {
    try {
      const raw = localStorage.getItem(KEY);
      const kept = raw ? (JSON.parse(raw) as KeptConditions) : null;
      return kept && typeof kept.lat === 'number' && typeof kept.lng === 'number' && typeof kept.at === 'number' && kept.conditions ? kept : null;
    } catch {
      return null;
    }
  },
  async write(kept: KeptConditions): Promise<void> {
    try {
      localStorage.setItem(KEY, JSON.stringify(kept));
    } catch {
      // Private mode or a full disk: the next reading asks the server again.
    }
  },
};

/** The session closed in this browser: where the person stood does not stay. */
export function forgetKeptConditions(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing kept.
  }
}
