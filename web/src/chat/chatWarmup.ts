/**
 * Getting a chat ready before it is opened (José 12/12): pointing at or
 * pressing its row starts its newest page and its members, so the click
 * finds them on the way or already here. The shell registers who does it;
 * a row only says which chat.
 */
export type WarmableChat = { id: string; lastSeq: number; encrypted?: boolean };
type Warmer = (chat: WarmableChat) => void;

/** Pointing has to rest this long: sweeping the list with the mouse asks nothing. */
export const HOVER_WARM_DELAY_MS = 150;

let warmer: Warmer | null = null;
let hoverTimer: ReturnType<typeof setTimeout> | null = null;

export function registerChatWarmer(next: Warmer): () => void {
  warmer = next;
  return () => {
    if (warmer === next) warmer = null;
  };
}

/** Now: the row was pressed or focused. */
export function warmChat(chat: WarmableChat): void {
  cancelHoverWarm();
  warmer?.(chat);
}

/** After a short rest of the pointer on the row. */
export function warmChatOnHover(chat: WarmableChat): void {
  cancelHoverWarm();
  hoverTimer = setTimeout(() => warmChat(chat), HOVER_WARM_DELAY_MS);
}

export function cancelHoverWarm(): void {
  if (hoverTimer) clearTimeout(hoverTimer);
  hoverTimer = null;
}

const pagesInFlight = new Map<string, Promise<unknown>>();

/** The newest page of a chat, asked once at a time: the warm-up and the open share the same request. */
export function newestPageOnce<T>(chatId: string, start: () => Promise<T>): Promise<T> {
  const pending = pagesInFlight.get(chatId) as Promise<T> | undefined;
  if (pending) return pending;
  const request = start().finally(() => pagesInFlight.delete(chatId));
  pagesInFlight.set(chatId, request);
  return request;
}
