import { closeRecents, openRecents, pickRecent, type RecentsSession } from '@lilachat/shared';

/**
 * The recents row of `emoji-picker-react` (pinned at 4.22.3), frozen while the
 * picker is open (José 30/11). On every tap the picker moves the emoji to the
 * front of its list in `localStorage` and redraws: the grid shifted under the
 * pointer and the same spot sent another emoji. The picker writes its list,
 * then calls `onEmojiClick` in the same click, before it redraws: putting the
 * list back there keeps the row still. The picks are stored when it closes.
 */
export const SUGGESTED_KEY = 'epr_suggested';
/** The picker keeps this many. */
const SUGGESTED_LIMIT = 14;

type SuggestedEntry = { unified: string; original: string; count: number };

function parseEntries(raw: string | null): SuggestedEntry[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((one: unknown) => {
      const candidate = one as Partial<SuggestedEntry> | null;
      if (typeof candidate?.unified !== 'string') return [];
      return [{ unified: candidate.unified, original: typeof candidate.original === 'string' ? candidate.original : candidate.unified, count: typeof candidate.count === 'number' ? candidate.count : 0 }];
    });
  } catch {
    // A value the picker cannot read either: no recents.
    return [];
  }
}

/** The stored list after a session's picks: in pick order, each pick counted. PURE. */
export function mergedSuggested(stored: readonly SuggestedEntry[], picked: readonly string[]): SuggestedEntry[] {
  const session: RecentsSession = { shown: stored.map((one) => one.unified), picked };
  return closeRecents(session, SUGGESTED_LIMIT).map((unified) => {
    const before = stored.find((one) => one.unified === unified);
    const times = picked.filter((one) => one === unified).length;
    return { unified, original: before?.original ?? unified, count: (before?.count ?? 0) + times };
  });
}

/** One opening of the picker: `pick` after each emoji click, `close` when it unmounts. Never throws. */
export function frozenSuggested(storage: Storage) {
  let snapshot: string | null = null;
  try {
    snapshot = storage.getItem(SUGGESTED_KEY);
  } catch {
    // Blocked storage: the picker has no recents to move either.
  }
  let stored = parseEntries(snapshot);
  let session = openRecents(stored.map((one) => one.unified));
  const write = (value: string | null) => {
    try {
      if (value === null) storage.removeItem(SUGGESTED_KEY);
      else storage.setItem(SUGGESTED_KEY, value);
    } catch {
      // Full or blocked storage: the recents stay as they were.
    }
  };
  return {
    pick(unified: string): void {
      session = pickRecent(session, unified);
      write(snapshot);
    },
    close(): void {
      if (!session.picked.length) return;
      // Closed twice (React's development remount) or reopened: the next round starts from what was stored.
      stored = mergedSuggested(stored, session.picked);
      snapshot = JSON.stringify(stored);
      write(snapshot);
      session = openRecents(stored.map((one) => one.unified));
    },
  };
}
