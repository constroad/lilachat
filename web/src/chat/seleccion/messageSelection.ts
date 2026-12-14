import { forwardsByReference, type ForwardableMessage } from '@lilachat/shared';

/**
 * Choosing several messages on the web (José 14/12: the APK forwards several
 * at once, the web only one). «Seleccionar» in the message menu starts it; a
 * click adds or removes, shift-click takes the whole range from the last one
 * clicked. Messages are known by `seq`: only what the server has can be chosen.
 * PURE.
 */

export type Selection = { readonly active: boolean; readonly seqs: ReadonlySet<number>; readonly anchor: number | null };

export const NO_SELECTION: Selection = Object.freeze({ active: false, seqs: new Set<number>(), anchor: null });

export function startSelection(seq: number): Selection {
  return { active: true, seqs: new Set([seq]), anchor: seq };
}

export function toggleSeq(selection: Selection, seq: number): Selection {
  const seqs = new Set(selection.seqs);
  if (seqs.has(seq)) seqs.delete(seq);
  else seqs.add(seq);
  return { active: seqs.size > 0, seqs, anchor: seqs.size > 0 ? seq : null };
}

/** An album is one row: it goes in or out whole, as its first photo says. */
export function toggleGroup(selection: Selection, seqs: readonly number[]): Selection {
  const first = seqs[0];
  if (first === undefined) return selection;
  const next = new Set(selection.seqs);
  const removing = next.has(first);
  for (const seq of seqs) {
    if (removing) next.delete(seq);
    else next.add(seq);
  }
  return { active: next.size > 0, seqs: next, anchor: next.size > 0 ? first : null };
}

/** Shift-click: every selectable seq between the anchor and this one joins. Without an anchor, a plain toggle. */
export function selectRange(selection: Selection, seq: number, selectableSeqs: readonly number[]): Selection {
  if (selection.anchor === null) return toggleSeq(selection, seq);
  const low = Math.min(selection.anchor, seq);
  const high = Math.max(selection.anchor, seq);
  const seqs = new Set(selection.seqs);
  for (const one of selectableSeqs) if (one >= low && one <= high) seqs.add(one);
  seqs.add(seq);
  return { active: true, seqs, anchor: seq };
}

type Batchable = { seq: number; estado?: unknown; deletedAt?: string | null };

/** What goes out, oldest first; a message deleted or still sending meanwhile is left out. */
export function orderedBatch<T extends Batchable>(messages: readonly T[], seqs: ReadonlySet<number>): T[] {
  return messages.filter((message) => seqs.has(message.seq) && message.seq > 0 && !message.estado && !message.deletedAt).sort((a, b) => a.seq - b.seq);
}

type Choosable = Omit<ForwardableMessage, 'chatId'> & { estado?: unknown; deletedAt?: string | null };

/** What can be chosen: a live message the server has, with something to forward (the same rule as `planDeReenvio`). */
export function isSelectable(message: Choosable): boolean {
  if (!(message.seq > 0) || message.estado || message.deletedAt || message.kind === 'system') return false;
  return forwardsByReference(message) || Boolean(message.body?.trim());
}
