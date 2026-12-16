import type { CSSProperties, ReactNode } from 'react';
import { Check } from 'lucide-react';

export type OptionProps = { testId: string; icon: ReactNode; title: string; badge?: string; hint?: string; checked: boolean; disabled: boolean; onSelect: () => void; children?: ReactNode; className?: string; style?: CSSProperties };

/**
 * One choice of «Sonido del sticker», a row of a One UI list (José 15/12, prototype `.acts`): 52 tall, its icon and
 * its words, a line above it (the list draws it) and a check when it is the chosen one. Only the chosen one opens.
 */
export function SoundOption({ testId, icon, title, badge, hint, checked, disabled, onSelect, children, className = '', style }: OptionProps) {
  return (
    <div className={className} style={style}>
      <button type="button" role="radio" aria-checked={checked} data-testid={testId} disabled={disabled} onClick={onSelect} className="flex min-h-[52px] w-full items-center gap-3.5 px-[18px] py-2 text-left transition-colors hover:bg-outline/10 disabled:opacity-60">
        <span className={`shrink-0 ${checked ? 'text-primary' : 'text-on-surface'}`}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-2 text-[15px] font-semibold ${checked ? 'text-primary' : 'text-on-surface'}`}>{title}{badge ? <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold uppercase text-primary">{badge}</span> : null}</span>
          {hint ? <span className="block truncate text-[12px] font-semibold text-on-surface-variant">{hint}</span> : null}
        </span>
        {checked ? <Check aria-hidden size={20} className="shrink-0 text-primary" /> : null}
      </button>
      {children ? <div className="px-[18px] pb-3">{children}</div> : null}
    </div>
  );
}
