/**
 * The recent-emojis row of an emoji picker (José 30/11: tapping the same emoji
 * several times sent different ones). Moving the picked emoji to the front on
 * every tap shifted the grid under the finger. While the picker is open the
 * row shown stays as it was; the picks are applied once it closes. PURE.
 */
export type RecentsSession = { shown: readonly string[]; picked: readonly string[] };

/** The emoji first, without repeats, up to `limit`. */
export function withRecentEmoji(recents: readonly string[], emoji: string, limit: number): string[] {
  if (!emoji.trim()) return recents.slice(0, limit);
  return [emoji, ...recents.filter((one) => one !== emoji)].slice(0, limit);
}

/** The picker opens: what it shows is fixed until it closes. */
export function openRecents(recents: readonly string[]): RecentsSession {
  return { shown: recents, picked: [] };
}

/** A pick while open: remembered, never shown yet. */
export function pickRecent(session: RecentsSession, emoji: string): RecentsSession {
  return { shown: session.shown, picked: [...session.picked, emoji] };
}

/** The picker closed: the row it will show next time, with the picks in the order they were made. */
export function closeRecents(session: RecentsSession, limit: number): string[] {
  return session.picked.reduce<string[]>((recents, emoji) => withRecentEmoji(recents, emoji, limit), session.shown.slice(0, limit));
}
