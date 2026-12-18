import { useRef, useState } from 'react';
import { unreadDividerOf, type UnreadDivider } from '@lilachat/shared';

/**
 * What was unread when a row was tapped: by the time the conversation mounts, its summary already says 0 (opening
 * reads it). The row that opens it writes it here first; the list takes it once.
 */
const unreadWhenTapped = new Map<string, { unread: number; at: number }>();
/** The conversation mounts its list more than once while it opens; past this, a tap is another opening. */
const TAP_VALID_MS = 10_000;
export function rememberUnreadAtOpen(chatId: string, unread: number): void {
  if (unread > 0) unreadWhenTapped.set(chatId, { unread, at: Date.now() });
  else unreadWhenTapped.delete(chatId);
}
const tappedUnreadOf = (chatId: string): number => {
  const tapped = unreadWhenTapped.get(chatId);
  return tapped && Date.now() - tapped.at < TAP_VALID_MS ? tapped.unread : 0;
};

/** What was unread when this chat opened: its summary, or what the tapped row said before opening read it. */
export function useUnreadAtOpen(chatId: string, unread: number | undefined): number {
  const [atOpen] = useState(() => Math.max(unread ?? 0, tappedUnreadOf(chatId)));
  return atOpen;
}

/**
 * «N mensajes no leídos» on the web (IA link 346), as the APK draws it: placed once, with what was unread when the chat
 * opened and the first messages that arrive; reading does not move it.
 */
export function useUnreadDivider(chatId: string, messages: readonly { seq: number; senderId: string }[], me: string, unread: number | undefined): UnreadDivider | null {
  const atOpen = useUnreadAtOpen(chatId, unread);
  const taken = useRef<UnreadDivider | null | undefined>(undefined);
  if (taken.current === undefined && messages.length > 0) {
    taken.current = unreadDividerOf(messages.map((message) => ({ id: String(message.seq), mine: message.senderId === me })), atOpen);
  }
  return taken.current ?? null;
}

/** The APK's pill (prototype `.pill2` in the accent's tint), centered between the messages. */
export function UnreadDividerPill({ label }: { label: string }) {
  return (
    <div data-testid="divisor-no-leidos" className="my-2.5 flex justify-center">
      <span className="rounded-full bg-primary/10 px-3 py-1 text-[12px] font-bold text-primary">{label}</span>
    </div>
  );
}
