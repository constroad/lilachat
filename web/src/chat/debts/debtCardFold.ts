import { useCallback, useEffect, useState } from 'react';

const KEY = 'lilachat.debtCard.';
/** Under this height the whole card would leave no room for the messages. */
const SHORT_VIEWPORT_PX = 640;

function readFold(chatId: string): boolean {
  try {
    const saved = window.localStorage.getItem(KEY + chatId);
    if (saved) return saved === 'folded';
  } catch {
    // A private window remembers nothing: the height decides.
  }
  return window.innerHeight < SHORT_VIEWPORT_PX;
}

/** Whether the summary is folded to one row: what the person left in that chat, or the height of the screen. */
export function useCardFold(chatId: string): [boolean, (folded: boolean) => void] {
  const [folded, setFolded] = useState(() => readFold(chatId));
  useEffect(() => {
    setFolded(readFold(chatId));
  }, [chatId]);
  const choose = useCallback(
    (next: boolean) => {
      setFolded(next);
      try {
        window.localStorage.setItem(KEY + chatId, next ? 'folded' : 'open');
      } catch {
        // Not remembered in this browser: it still folds until the page closes.
      }
    },
    [chatId]
  );
  return [folded, choose];
}
