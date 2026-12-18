import { useState } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { CommandPrompt } from '@lilachat/shared';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * The command already chosen, as José approved it (18/12, prototype «Panel de /obrix»): ONE quiet card. A line with
 * who answers and that only I see it, a × that clears the command, and the questions as plain rows, one tap away.
 * It rises 8 px in 220 ms (cubic-bezier .2,.8,.2,1) and sinks back in 180 ms when it closes; nothing else moves.
 */
export function CommandPromptCard(props: { prompt: CommandPrompt | null; onWrite: (text: string) => void }) {
  // The last card stays while it sinks: kept during render, no effect (the repo's effect rule).
  const [last, setLast] = useState<CommandPrompt | null>(props.prompt);
  if (props.prompt && props.prompt !== last) setLast(props.prompt);
  const leaving = !props.prompt && last !== null;
  if (leaving && reducedMotion()) setLast(null);
  const prompt = props.prompt ?? last;
  if (!prompt) return null;
  return (
    <div
      data-testid="comando-elegido"
      onAnimationEnd={() => (leaving ? setLast(null) : undefined)}
      className={`mb-2 overflow-hidden rounded-[20px] border border-outline/10 bg-surface shadow-[0_8px_24px_rgba(0,0,0,0.08)] ${leaving ? 'pointer-events-none animate-[prompt-sink_180ms_cubic-bezier(0.4,0,1,1)_both]' : 'animate-[prompt-rise_220ms_cubic-bezier(0.2,0.8,0.2,1)_both]'}`}
    >
      <div className="flex min-h-[44px] items-center gap-2 py-1 pl-3.5 pr-0.5">
        <span aria-hidden className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] bg-on-surface"><span className="h-[9px] w-[9px] rounded-[3px] border-2 border-background" /></span>
        <b className="shrink-0 text-sm">{prompt.title}</b>
        <span className="min-w-0 flex-1 truncate text-xs text-on-surface-variant">{prompt.line}</span>
        <button type="button" data-testid="btn-cerrar-comando" aria-label="Cerrar" onMouseDown={(event) => event.preventDefault()} onClick={() => props.onWrite('')} className="grid h-11 w-11 shrink-0 place-items-center text-on-surface-variant"><X size={18} /></button>
      </div>
      {prompt.questions.length ? (
        <div className="border-t border-outline/10 py-1">
          {prompt.questions.map((question, index) => (
            <button key={question} type="button" data-testid={`pregunta-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => props.onWrite(`/${prompt.command} ${question}`)} className="flex min-h-[48px] w-full items-center gap-3 px-4 text-left text-[15px] font-medium hover:bg-on-surface/5">
              <span className="flex-1">{question}</span>
              <ArrowUpRight size={16} className="text-on-surface-variant" aria-hidden />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
