import { useEffect, useRef, useState } from 'react';
import { beginChatOpening } from './chatOpening';

/**
 * Which of a chat's rarely used screens were opened at least once (José
 * 14/12): the thread, the viewer, the sheets and the modals were mounted with
 * the chat and ran their hooks before the first paint. Each mounts the first
 * time it opens and then stays, so it keeps its closing animation.
 */
export function useFirstUse<K extends string>(open: Record<K, boolean>): Record<K, boolean> {
  const used = useRef({} as Record<K, boolean>);
  for (const key of Object.keys(open) as K[]) if (open[key]) used.current[key] = true;
  return used.current;
}

/** Holds the chat's side requests while it opens (`chatOpening.ts`); started in the first render, before any effect. */
export function useChatOpeningGate(chatId: string): void {
  const [opening] = useState(() => ({ chatId, end: beginChatOpening() }));
  useEffect(() => {
    return () => opening.end();
  }, [opening]);
  useEffect(() => {
    if (chatId === opening.chatId) return;
    const end = beginChatOpening();
    return () => end();
  }, [chatId, opening]);
}
