import { useCallback, useMemo, type ReactElement } from 'react';
import { MessageMenuOverlay, type MenuTarget } from './MessageMenuOverlay';
import { FLAT_INDENT } from './FlatMessageRow';
import { drawsAsFlatRow } from './rowKinds';
import type { ChatMessage } from './useChat';

/**
 * The long-press menu of the chat (`MessageMenuOverlay`): shown while exactly
 * one message is chosen, aligned like the bubble it floats over.
 */
export function useMessageMenu(params: {
  chatId: string;
  chosen: readonly ChatMessage[];
  flat: boolean;
  myUserId: string;
  jwt: string;
  encrypted: boolean;
  onReact: (seq: number, emoji: string | null) => void;
  onMore: (seq: number) => void;
  openThread: (seq: number) => void;
  clearSelection: () => void;
}): ReactElement {
  const { chosen, flat, myUserId, openThread, clearSelection } = params;
  const target = useMemo<MenuTarget | null>(() => {
    if (chosen.length !== 1) return null;
    const [message] = chosen;
    if (message.kind === 'system') return { message, align: 'center', inset: 0 };
    if (flat && drawsAsFlatRow(message)) return { message, align: 'start', inset: FLAT_INDENT };
    return { message, align: message.senderId === myUserId ? 'end' : 'start', inset: 0 };
  }, [chosen, flat, myUserId]);
  const onThread = useCallback(
    (seq: number) => {
      clearSelection();
      openThread(seq);
    },
    [clearSelection, openThread]
  );
  return <MessageMenuOverlay chatId={params.chatId} target={target} myUserId={myUserId} jwt={params.jwt} encrypted={params.encrypted} onReact={params.onReact} onMore={params.onMore} onThread={onThread} onClose={clearSelection} />;
}
