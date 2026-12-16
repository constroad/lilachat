import { isSalesProspect, prospectNameOf, type ProspectView } from './prospectBoard.js';
import type { ChangeOutcome } from './prospectChange.js';

/**
 * «No es cliente» (José 16/12, via agentes): the ads also bring people who want to SELL something, and each one stayed
 * as a prospect and as a pending follow-up. A seller takes them out of the inbox from the row: `listing: 'chat'`, so
 * the conversation stays in the Chats tab, without its unread and without ringing until the person writes again.
 * Lilachat keeps the decision and tells agentes with `prospect.listing.requested`. PURE.
 */
export type ProspectListing = NonNullable<ProspectView['listing']>;
export const NOT_CLIENT_LABEL = 'No es cliente';
const LISTINGS: readonly unknown[] = ['prospect', 'chat'] satisfies ProspectListing[];

export type ListingChange = { version: number; listing: ProspectListing };

/** The body of the change. `version` is the one the seller saw. */
export function validateListingChange(raw: unknown): { ok: true; change: ListingChange } | { ok: false; message: string } {
  const { version, listing } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) return { ok: false, message: 'version va como el número que viste, desde 0.' };
  if (!LISTINGS.includes(listing)) return { ok: false, message: 'listing va como prospect o chat.' };
  return { ok: true, change: { version, listing: listing as ProspectListing } };
}

/** Dali closed it as lost by itself (it reads like a supplier) and no person decided: the row offers the action in sight. */
export const looksLikeSupplier = (prospect: Pick<ProspectView, 'stage' | 'result' | 'listing'>): boolean => isSalesProspect(prospect) && prospect.stage === 'lost' && !prospect.result;

type QuietRef = Pick<ProspectView, 'chatId' | 'listing' | 'quietSeq'>;

/**
 * The space's chats without what a dismissed person had unread: it must not move from the inbox to the Chats tab. The
 * server counts the same (`quietSeq` of the chat); this covers the moment before the chats are read again.
 */
export function quietedChats<T extends { id: string; unread: number; lastSeq: number }>(chats: readonly T[], prospects: readonly QuietRef[]): readonly T[] {
  const quiet = new Map(prospects.flatMap((one) => (one.listing === 'chat' && one.quietSeq !== undefined ? [[one.chatId, one.quietSeq] as const] : [])));
  const pending = (chat: T): number => Math.min(chat.unread, Math.max(0, chat.lastSeq - (quiet.get(chat.id) ?? 0)));
  if (!chats.some((chat) => quiet.has(chat.id) && pending(chat) !== chat.unread)) return chats;
  return chats.map((chat) => (quiet.has(chat.id) ? { ...chat, unread: pending(chat) } : chat));
}

/** A toast that can take back what it tells; without `undo` it only tells. */
export type UndoToast = { text: string; undo: (() => Promise<void>) | null };

/** What the web and the APK lend to the flow: the request, the list on screen and the notices. */
export type DismissDesk = {
  save: (prospect: ProspectView, listing: ProspectListing) => Promise<ChangeOutcome>;
  show: (prospect: ProspectView) => void;
  reload: () => void;
  tell: (message: string) => void;
  toast: (toast: UndoToast | null) => void;
};

/**
 * The row leaves at once and the toast offers to undo it; the server's refusal brings it back with the reason. An undo
 * tapped before the answer waits for it: it has to go with the version that the first change leaves.
 */
export async function dismissProspect(prospect: ProspectView, lastSeq: number, desk: DismissDesk): Promise<void> {
  const answer = desk.save(prospect, 'chat');
  let undone = false;
  const undo = async () => {
    undone = true;
    desk.show(prospect);
    const first = await answer;
    if (!first.ok) return;
    const back = await desk.save(first.prospect, 'prospect');
    if (back.ok) return desk.show(back.prospect);
    desk.show(first.prospect);
    refused(back, desk);
  };
  desk.show({ ...prospect, listing: 'chat', quietSeq: lastSeq });
  desk.toast({ text: `${NOT_CLIENT_LABEL}: ${prospectNameOf(prospect)}`, undo });
  const outcome = await answer;
  if (outcome.ok) {
    if (!undone) desk.show(outcome.prospect);
    return;
  }
  desk.toast(null);
  desk.show(prospect);
  refused(outcome, desk);
}

function refused(outcome: Extract<ChangeOutcome, { ok: false }>, desk: DismissDesk): void {
  if (outcome.stale) desk.reload();
  desk.tell(outcome.message);
}
