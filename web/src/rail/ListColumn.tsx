import { useLayoutEffect, useState, type ReactNode } from 'react';
import { PullToRefresh } from '../pwa/pullToRefresh';
import { listEntersBack } from '../chat/conversationMotion';
import { screensMoveTogether } from '../chat/motion/screenMove';
import { lastChatClosedAt } from '../chat/lastChatClosed';

/**
 * On a phone the list takes the column and the bar floats over its bottom
 * (One UI redesign, José 15/12); on a computer the list keeps its place in the
 * row. The chat lists scroll under the translucent bar and pad themselves;
 * `reserveBar` keeps the bar's room for a column that does not (Dali's desk).
 */
export function ListColumn({ phone, nav, reserveBar, onColumn, children }: { phone: boolean; nav: ReactNode; reserveBar?: boolean; /** The computer's column, where the pages go (`PageHostContext`). */ onColumn?: (element: HTMLElement | null) => void; children: ReactNode }) {
  const back = useBackFromChat();
  if (!phone) return <div ref={onColumn} className="relative flex h-full shrink-0">{children}</div>;
  return (
    <div className={`relative flex min-w-0 flex-1 flex-col ${back ? 'oneui-chat-back' : ''}`}>
      <div className={`min-h-0 flex-1 ${reserveBar ? 'pb-[calc(96px+env(safe-area-inset-bottom))]' : ''}`}><PullToRefresh onRefresh={() => window.location.reload()}>{children}</PullToRefresh></div>
      {nav}
    </div>
  );
}

/** One UI (José 15/12): on a phone the list slides back in from the left when a chat just closed, never on the first load. */
function useBackFromChat(): boolean {
  const [back, setBack] = useState(false);
  // Before the paint, after the closing chat's own cleanup noted the time (`lastChatClosed`).
  useLayoutEffect(() => {
    if (!screensMoveTogether() && listEntersBack(lastChatClosedAt(), performance.now())) setBack(true);
  }, []);
  return back;
}
