import type { ReactNode } from 'react';
import { PullToRefresh } from '../pwa/pullToRefresh';

/**
 * On a phone the list takes the column and the bar floats over its bottom
 * (One UI redesign, José 15/12); on a computer the list keeps its place in the
 * row. The chat lists scroll under the translucent bar and pad themselves;
 * `reserveBar` keeps the bar's room for a column that does not (Dali's desk).
 */
export function ListColumn({ phone, nav, reserveBar, children }: { phone: boolean; nav: ReactNode; reserveBar?: boolean; children: ReactNode }) {
  if (!phone) return <>{children}</>;
  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div className={`min-h-0 flex-1 ${reserveBar ? 'pb-[calc(96px+env(safe-area-inset-bottom))]' : ''}`}><PullToRefresh onRefresh={() => window.location.reload()}>{children}</PullToRefresh></div>
      {nav}
    </div>
  );
}
