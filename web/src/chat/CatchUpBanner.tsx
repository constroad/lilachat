import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  CATCH_UP_FAILED,
  CATCH_UP_FOLD,
  CATCH_UP_OFFLINE,
  CATCH_UP_ONLY_YOU,
  CATCH_UP_TIMEOUT_MS,
  CATCH_UP_WAIT_TEXT,
  MOTION_MS,
  catchUpLine,
  catchUpNext,
  catchUpSeconds,
  catchUpShows,
  cssEasing,
  type CatchUpEvent,
  type CatchUpPhase,
} from '@lilachat/shared';
import { TypingOrbit } from './typing/TypingOrbit';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

async function askLila(chatId: string, jwt: string, sinceSeq: number | undefined): Promise<string> {
  try {
    const response = await fetch('/api/assistant/catch-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify({ chatId, sinceSeq }),
      signal: AbortSignal.timeout(CATCH_UP_TIMEOUT_MS),
    });
    const payload = (await response.json().catch(() => ({}))) as { text?: string; message?: string };
    return response.ok ? (payload.text ?? '') : (payload.message ?? CATCH_UP_FAILED);
  } catch {
    return CATCH_UP_OFFLINE;
  }
}

/** Lila reading: the orbit, the words and the real seconds, ticking only while she reads. */
function Reading() {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(since);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);
  return (
    <div data-testid="ponme-al-dia-leyendo" className="flex items-center gap-2.5 px-4 pb-4 pt-0.5 text-[15px] text-primary">
      <TypingOrbit className="bg-primary" />
      {CATCH_UP_WAIT_TEXT}
      <span className="text-[13px] text-on-surface-variant">{catchUpSeconds(since, now)}</span>
    </div>
  );
}

/**
 * «Ponme al día» on the web, as José approved it in the prototype (18/12) and the APK draws it: one floating line
 * over the conversation, Lila's summary under it only for whoever asked, and it folds from its top edge as it leaves.
 */
export function CatchUpBanner({ chatId, jwt, unread, sinceSeq }: { chatId: string; jwt: string; /** Real unread of others when the chat opened. */ unread: number; /** What I had read when it opened. */ sinceSeq?: number }) {
  const [phase, setPhase] = useState<CatchUpPhase>('offered');
  const [text, setText] = useState('');
  const count = useRef(0);
  if (phase === 'offered' && unread > count.current) count.current = unread;
  const send = (event: CatchUpEvent) => setPhase((now) => catchUpNext(now, event, count.current));
  const band = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = band.current;
    if (phase !== 'folding') return undefined;
    if (!element || reducedMotion() || typeof element.animate !== 'function') {
      send('folded');
      return undefined;
    }
    const fold = element.animate(
      [{ opacity: 1, transform: 'scale(1, 1)' }, { opacity: 0, transform: `scale(${CATCH_UP_FOLD.scaleX}, ${CATCH_UP_FOLD.scaleY})` }],
      { duration: MOTION_MS.catchUpFold, easing: cssEasing('accelerate'), fill: 'forwards' }
    );
    fold.onfinish = () => send('folded');
    return () => fold.cancel();
  }, [phase]);

  if (!catchUpShows(count.current, phase)) return null;
  const line = catchUpLine(count.current, phase);
  const open = phase === 'loading' || phase === 'summary';
  const ask = async () => {
    send('ask');
    setText(await askLila(chatId, jwt, sinceSeq));
    send('answer');
  };

  return (
    <div
      ref={band}
      data-testid="banda-ponme-al-dia"
      className={`pointer-events-auto mx-3 mt-2 origin-top overflow-hidden bg-surface shadow-[0_6px_24px_rgb(0_0_0/0.18)] ${open ? 'rounded-[20px]' : 'rounded-[24px]'} ${phase === 'folding' ? 'pointer-events-none' : ''}`}
    >
      <div className="flex min-h-12 items-center gap-2.5 pl-2.5 pr-1">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
          <Sparkles size={15} aria-hidden />
        </span>
        <p className="min-w-0 flex-1 truncate text-[14px] text-on-surface">
          <b>{line.title}</b>
          <span className="text-on-surface-variant">{line.detail}</span>
        </p>
        {phase === 'offered' || (phase === 'folding' && !text) ? (
          <button type="button" data-testid="btn-ponme-al-dia" onClick={() => void ask()} className="min-h-11 px-2.5 text-[14px] font-bold text-primary">
            Ponme al día
          </button>
        ) : null}
        <button type="button" data-testid="btn-cerrar-ponme-al-dia" aria-label="Cerrar" onClick={() => send('close')} className="grid size-11 place-items-center text-on-surface-variant">
          <X size={18} aria-hidden />
        </button>
      </div>
      {phase === 'loading' ? <Reading /> : null}
      {phase === 'summary' || (phase === 'folding' && text) ? (
        <div className="px-4 pb-3.5">
          <p data-testid="resumen-lila" className="whitespace-pre-line text-[15px] leading-[22px] text-on-surface">{text}</p>
          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-[12px] text-on-surface-variant">{CATCH_UP_ONLY_YOU}</span>
            <button type="button" data-testid="btn-listo-ponme-al-dia" onClick={() => send('close')} className="min-h-10 rounded-full bg-surface-variant px-4 text-[14px] font-bold text-on-surface">
              Listo
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
