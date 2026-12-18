/**
 * Cards that change while they are on screen (José 17/12, «sí, haz las tres después de la obra»): the m³ dispatched bar
 * and a tank's liquid go from the old value to the new one, once, and the band of what waits on the phone counts down
 * to a check. And the first time a card appears (José 18/12, «dónde están las animaciones en las tarjetas»): in the
 * answer only for me, posted to the channel, or scrolled into view, its tanks fill from empty and its bars grow from
 * zero, one after the other; never again for that card (`createLiveEntries`). PURE.
 */

/**
 * The bar or a tank's liquid goes from the old value to the new one in this, with the `standard` curve (José approved
 * 500-700 ms on 17/12). Longer than any chat move (`MOTION_MS`, ≤320): a level read at a glance needs the time to be seen.
 */
export const LIVE_FILL_MS = 600;

/** What a cell remembers of the card it shows: which card (chat:seq[:block[:tank]]) and its last value. */
export type LiveMemo = { key: string | null; value: number } | null;

/**
 * The key of a card in the conversation (`chat:seq`), or null where nothing moves: an answer only for me (seq 0,
 * «/tanques»), a thread's reply (`still`).
 */
export const liveCardKey = (chatId: string, seq: number, still = false): string | null => (still || seq <= 0 ? null : `${chatId}:${seq}`);
/** One part of one block of that card (`chat:seq:index:part`); a detail sheet shows the card as it is. */
export const livePartKey = (card: string | null, index: number | null, part: string): string | null => (card === null || index === null ? null : `${card}:${index}:${part}`);

/** The cell's step on each render: `from` is where the motion starts, or null when nothing moves. */
export function liveStep(memo: LiveMemo, key: string | null, value: number): { memo: LiveMemo; from: number | null } {
  const same = memo !== null && key !== null && memo.key === key;
  return { memo: { key, value }, from: same && memo.value !== value ? memo.value : null };
}

/** Between one tank (or bar) of a card and the next, when they fill on appearing. */
export const LIVE_STAGGER_MS = 60;
/** At most this many fills run at once: a low-end phone with a long card shows the rest as they are. */
export const LIVE_ENTRY_CAP = 8;
/** How many parts it remembers having filled; the oldest are forgotten first. */
const LIVE_ENTRY_MEMORY = 600;
/** A second render of the same mount within this asks again and gets the same answer (React may render twice). */
const SAME_MOUNT_MS = 50;

/** The key of a card for its entry: a message of the conversation (a thread's too), or an answer only for me. */
export const liveEntryKey = (chatId: string, seq: number, answerId?: string): string | null =>
  answerId ? `${chatId}:answer:${answerId}` : seq > 0 ? `${chatId}:${seq}` : null;

/**
 * Which part fills on appearing and after how long (ms), or null when it shows as it is: seen before, no key, or
 * already `LIVE_ENTRY_CAP` filling. Parts claimed together go one after the other, `LIVE_STAGGER_MS` apart.
 */
export function createLiveEntries(options: { cap?: number; stagger?: number; fill?: number } = {}) {
  const cap = options.cap ?? LIVE_ENTRY_CAP;
  const stagger = options.stagger ?? LIVE_STAGGER_MS;
  const fill = options.fill ?? LIVE_FILL_MS;
  const seen = new Map<string, { at: number; delay: number | null }>();
  let ends: number[] = [];
  let nextStart = -Infinity;
  return {
    claim(key: string | null, now: number): number | null {
      if (key === null) return null;
      const before = seen.get(key);
      if (before) return now >= before.at && now - before.at < SAME_MOUNT_MS ? before.delay : null;
      ends = ends.filter((end) => end > now);
      const delay = ends.length >= cap ? null : Math.max(0, nextStart - now);
      if (delay !== null) {
        nextStart = now + delay + stagger;
        ends.push(now + delay + fill);
      }
      seen.set(key, { at: now, delay });
      if (seen.size > LIVE_ENTRY_MEMORY) seen.delete(seen.keys().next().value!);
      return delay;
    },
  };
}

/** The app's one memory of the parts already filled: a recycled or remounted cell never fills them again. */
export const liveEntries = createLiveEntries();

/** The band's mark: a cloud while some wait, a check once all went; one refused is never a check. */
export type BandMark = 'upload' | 'alert' | 'done';
export function bandMark(state: { waiting: number; stuck: number; sent: boolean }): BandMark {
  if (state.stuck > 0) return 'alert';
  if (state.waiting > 0 || !state.sent) return 'upload';
  return 'done';
}
