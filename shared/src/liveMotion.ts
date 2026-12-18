/**
 * Cards that change while they are on screen (José 17/12, «sí, haz las tres después de la obra»): the m³ dispatched bar
 * and a tank's liquid go from the old value to the new one, once, and the band of what waits on the phone counts down
 * to a check. ONLY live: the first time a card is seen (opening, history, scroll) it shows as it is. PURE.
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

/** The band's mark: a cloud while some wait, a check once all went; one refused is never a check. */
export type BandMark = 'upload' | 'alert' | 'done';
export function bandMark(state: { waiting: number; stuck: number; sent: boolean }): BandMark {
  if (state.stuck > 0) return 'alert';
  if (state.waiting > 0 || !state.sent) return 'upload';
  return 'done';
}
