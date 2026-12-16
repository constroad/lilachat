import { Slash, Sparkles } from 'lucide-react';
import type { CommandPrompt } from '@lilachat/shared';

/** The command already chosen (prototype `comandos`): what it does, that only I see the answer, and Lila's questions one tap away. */
export function CommandPromptCard(props: { prompt: CommandPrompt | null; onWrite: (text: string) => void }) {
  const { prompt } = props;
  if (!prompt) return null;
  const Icon = prompt.questions.length ? Sparkles : Slash;
  return (
    <div data-testid="comando-elegido" className="mb-2 space-y-2">
      <div className="flex items-center gap-3 rounded-[26px] bg-surface px-4 py-3.5 shadow-lg">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-on-surface text-background"><Icon size={20} /></span>
        <span className="min-w-0"><b className="block truncate text-base">{prompt.title}</b><span className="block truncate text-[13px] text-on-surface-variant">{prompt.line}</span></span>
      </div>
      {prompt.questions.length ? (
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {prompt.questions.map((question, index) => (
            <button key={question} type="button" data-testid={`pregunta-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => props.onWrite(`/${prompt.command} ${question}`)} className="min-h-[44px] shrink-0 rounded-full bg-surface px-4 text-sm font-bold hover:bg-surface/70">{question}</button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
