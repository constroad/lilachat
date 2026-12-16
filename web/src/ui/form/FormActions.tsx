import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * The main button of a screen (José 16/12, prototype `.cta` of `out_o9/v9`): 54 high, all round,
 * graphite in light and white in dark. `card`: the one beside it. Off, it is grey and still says what
 * it would do.
 */
export function Cta(props: { testId: string; children: ReactNode; onClick: () => void; disabled?: boolean; busy?: boolean; tone?: 'ink' | 'card'; Icon?: LucideIcon; className?: string; label?: string }) {
  const look = props.tone === 'card' ? 'bg-surface text-on-surface hover:bg-surface-variant' : 'bg-on-surface text-surface hover:opacity-90';
  return (
    <button
      type="button"
      data-testid={props.testId}
      aria-label={props.label}
      aria-busy={props.busy || undefined}
      disabled={props.disabled || props.busy}
      onClick={props.onClick}
      className={`flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full px-5 text-base font-extrabold transition-opacity ${props.disabled ? 'cursor-default bg-surface-variant text-on-surface-variant' : `${look} disabled:opacity-60`} ${props.className ?? ''}`}
    >
      {props.Icon ? <props.Icon size={20} className="shrink-0" aria-hidden /> : null}
      <span className="min-w-0 truncate">{props.children}</span>
    </button>
  );
}

const LINK_TONE = { muted: 'text-on-surface-variant', accent: 'text-primary', danger: 'text-error' } as const;

/** A way out in words, 44 for a finger (prototype `.lnk`). */
export function TextLink(props: { testId?: string; children: ReactNode; label?: string; onClick: () => void; tone?: keyof typeof LINK_TONE; disabled?: boolean; className?: string }) {
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} disabled={props.disabled} onClick={props.onClick} className={`min-h-[44px] px-3 text-[15px] font-bold enabled:hover:underline ${LINK_TONE[props.tone ?? 'muted']} ${props.className ?? ''}`}>
      {props.children}
    </button>
  );
}

export type Choice<K extends string | number> = { key: K; label: ReactNode; testId: string; ariaLabel?: string };

/** Two or three ways of seeing or writing the same thing (prototype `.sg`): the chosen one is filled. */
export function FillSegments<K extends string | number>(props: { choices: readonly Choice<K>[]; value: K; onChange: (key: K) => void; testId?: string }) {
  return (
    <div role="tablist" data-testid={props.testId} className="flex shrink-0 gap-1 rounded-3xl bg-surface p-1">
      {props.choices.map((choice) => {
        const on = choice.key === props.value;
        return (
          <button key={choice.key} type="button" role="tab" data-testid={choice.testId} aria-label={choice.ariaLabel} aria-selected={on} onClick={() => props.onChange(choice.key)} className={`min-h-[44px] min-w-0 flex-1 truncate rounded-[20px] px-2 text-[15px] font-bold ${on ? 'bg-on-surface text-surface' : 'text-on-surface-variant hover:text-on-surface'}`}>
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}

/** Choices side by side (prototype `.pills` and `.rs`): the ones in `selected` are filled. `on`: what they sit on. */
export function ChoicePills<K extends string | number>(props: { choices: readonly Choice<K>[]; selected: readonly K[]; onPress: (key: K) => void; grows?: boolean; on?: 'card' | 'ground'; tone?: 'ink' | 'tint'; disabled?: boolean; label?: string }) {
  const rest = props.on === 'ground' ? 'bg-surface' : 'bg-background';
  const fill = props.tone === 'tint' ? 'bg-primary/[0.14] text-primary' : 'bg-on-surface text-surface';
  return (
    <div role="group" aria-label={props.label} className={`flex gap-2 ${props.grows ? '' : 'flex-wrap'}`}>
      {props.choices.map((choice) => {
        const on = props.selected.includes(choice.key);
        return (
          <button key={choice.key} type="button" data-testid={choice.testId} aria-label={choice.ariaLabel} aria-pressed={on} disabled={props.disabled} onClick={() => props.onPress(choice.key)} className={`min-h-[44px] min-w-0 truncate rounded-full text-sm font-bold disabled:opacity-60 ${props.grows ? 'flex-1 px-2' : 'px-4'} ${on ? fill : `${rest} text-on-surface hover:bg-surface-variant`}`}>
            {choice.label}
          </button>
        );
      })}
    </div>
  );
}
