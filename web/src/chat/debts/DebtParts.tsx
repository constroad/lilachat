import { useEffect, useRef, type ReactNode } from 'react';
import { Overlay } from '../../ui/Overlay';
import { useReturnFocus } from './useReturnFocus';

export const KICKER = 'text-[11px] font-bold uppercase leading-[14px] tracking-[0.08em] text-on-surface-variant';
export const CARD = 'rounded-card border border-outline/20 bg-surface';
export const FIELD = 'w-full rounded-card border border-outline/25 bg-surface text-[14px] outline-none focus:border-primary aria-[invalid=true]:border-error';
export const PRIMARY_BUTTON = 'flex min-h-[48px] w-full items-center justify-center rounded-card bg-primary px-3 text-[14px] font-semibold text-on-primary disabled:opacity-40';
export const THIN_BUTTON = 'flex min-h-[48px] w-full items-center justify-center rounded-card border border-outline/30 bg-surface px-3 text-[14px] font-semibold text-on-surface hover:bg-background';

/** The dialog of every debt screen (a sheet on a phone): title and one line under it. */
export function DebtDialog(props: { title: string; subtitle?: string; action?: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode }) {
  useReturnFocus();
  const title = useRef<HTMLHeadingElement>(null);
  // Without a field that took it, the focus starts on the title: Tab goes on inside the dialog, not behind it.
  useEffect(() => {
    if (!document.activeElement?.closest('[role="dialog"]')) title.current?.focus();
  }, []);
  const header = (
    <div className="flex min-h-[44px] items-center gap-2">
      <div className="min-w-0 flex-1">
        <h2 ref={title} tabIndex={-1} className="truncate text-[20px] font-extrabold leading-[26px] tracking-tight outline-none">{props.title}</h2>
        {props.subtitle ? <p data-testid="deuda-subtitulo" className="text-[14px] leading-5 tabular-nums text-on-surface-variant">{props.subtitle}</p> : null}
      </div>
      {props.action}
    </div>
  );
  return (
    <Overlay title={props.title} header={header} onClose={props.onClose} footer={props.footer}>
      {props.children}
    </Overlay>
  );
}

/** How much is paid, thin and in the accent. */
export function DebtProgress({ percent, slim }: { percent: number; slim?: boolean }) {
  return (
    <div role="progressbar" aria-label="Pagado" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={`w-full overflow-hidden rounded-full bg-primary/15 ${slim ? 'h-1.5' : 'h-2'}`}>
      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function DebtAvatar({ person }: { person: string }) {
  return <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15 text-[17px] font-bold text-primary">{([...person.trim()][0] ?? '?').toUpperCase()}</span>;
}

/** A question with two answers side by side: «Debo / Me deben», «Me prestaron / Yo presté». */
export function TwoWay<T extends string>(props: { label: string; value: T; options: readonly { value: T; label: string }[]; testId: string; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={props.label} className="grid grid-cols-2 gap-1 rounded-card border border-outline/20 bg-background p-1">
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={props.value === option.value}
          data-testid={`${props.testId}-${option.value}`}
          onClick={() => props.onChange(option.value)}
          className={`min-h-[44px] rounded-lg px-2 text-[14px] ${props.value === option.value ? 'bg-surface font-semibold text-on-surface shadow-sm' : 'font-medium text-on-surface-variant hover:text-on-surface'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SwitchRow(props: { label: string; hint?: string; on: boolean; testId: string; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-[52px] cursor-pointer items-center gap-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{props.label}</span>
        {props.hint ? <span className="block text-[12px] text-on-surface-variant">{props.hint}</span> : null}
      </span>
      <input type="checkbox" role="switch" data-testid={props.testId} checked={props.on} onChange={() => props.onChange(!props.on)} className="h-5 w-5 accent-primary" />
    </label>
  );
}
