import { AlertTriangle, Check, Clock, ExternalLink, Trash2, type LucideIcon } from 'lucide-react';
import { botMarkPills, type BotMarkIcon, type BotMarkPill } from '@lilachat/shared';
import { TONE } from '../botBlocks/tones';

/**
 * Under a bubble (photo, file or text) of any chat, row or thread: the status marks bots put on it (José 25/12),
 * «Registrado en Portal · S/ 120.00», «Sin registrar», «Borrado en Portal». One with a link opens it in a new tab.
 * Theme tones only, the same as the cards' blocks.
 */
const ICON: Record<BotMarkIcon, LucideIcon> = { check: Check, clock: Clock, removed: Trash2, alert: AlertTriangle };
const PILL = 'inline-flex min-h-[26px] max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-bold leading-4 motion-safe:animate-[prompt-rise_340ms_cubic-bezier(0.2,0.8,0.2,1)]';

function PillBody({ pill }: { pill: BotMarkPill }) {
  const Icon = ICON[pill.icon];
  return (
    <>
      <Icon size={13} strokeWidth={2.6} aria-hidden className="shrink-0" />
      <span className="min-w-0 truncate">{pill.label}</span>
      {pill.url ? <ExternalLink size={12} aria-hidden className="shrink-0 opacity-70" /> : null}
    </>
  );
}

export function BotMarkPillsWeb({ seq, marks, mine }: { seq: number; marks: unknown; mine: boolean }) {
  const pills = botMarkPills(marks);
  if (!pills.length) return null;
  return (
    <div data-testid={`marcas-bot-${seq}`} className={`mt-1 flex max-w-full flex-wrap gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
      {pills.map((pill) => {
        const look = `${PILL} ${TONE[pill.tone].soft} ${TONE[pill.tone].text}`;
        const testId = `marca-bot-${seq}-${pill.id}`;
        return pill.url ? (
          <a key={pill.id} data-testid={testId} href={pill.url} target="_blank" rel="noopener noreferrer" aria-label={pill.a11y} onClick={(event) => event.stopPropagation()} className={`${look} hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1`}>
            <PillBody pill={pill} />
          </a>
        ) : (
          <span key={pill.id} data-testid={testId} className={look}>
            <PillBody pill={pill} />
          </span>
        );
      })}
    </div>
  );
}
