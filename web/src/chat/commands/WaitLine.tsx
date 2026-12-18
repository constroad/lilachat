import { useEffect, useState } from 'react';
import { WAIT_SLOW_TEXT, waitLine, type EphemeralAnswer } from '@lilachat/shared';
import { TypingOrbit, useWordRise } from '../typing/TypingOrbit';

/**
 * While an app or Lila works (José 17/12): the dots that turn, who works in Spanish and the real seconds,
 * «Lila está trabajando… 12 s»; past 20 s, that it takes longer than usual. Before, three bare dots. The tick ends when
 * the answer comes or the screen gives up (45 s). The APK twin is `app/src/chat/commands/WaitLine.tsx`.
 */
export function WaitLine({ answer }: { answer: EphemeralAnswer }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const word = useWordRise<HTMLSpanElement>();
  const line = waitLine(answer, answer.since, now);
  return (
    <div data-testid="efimera-pensando" role="status" aria-label={line.words} className="px-0.5 pb-1 pt-1">
      <p className="flex min-h-7 items-center gap-2.5">
        <TypingOrbit className="bg-primary" />
        <span ref={word} className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate text-[15px] font-medium text-primary">{line.words}</span>
          {line.seconds ? <span data-testid="efimera-pensando-segundos" className="shrink-0 text-[13px] tabular-nums text-on-surface-variant">{line.seconds}</span> : null}
        </span>
      </p>
      {line.slow ? <p className="mt-0.5 text-[13px] text-on-surface-variant">{WAIT_SLOW_TEXT}</p> : null}
    </div>
  );
}
