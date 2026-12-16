import type { ReactNode } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';

/** One row of «Ajustes», as the prototype's `.srow` (`out_o9/v7`, José 16/12): the choices that draw their own use it too. */
export const SETTINGS_ROW = 'flex min-h-[58px] w-full items-center gap-3 px-4 py-2 text-left text-[15px] font-semibold hover:bg-background';
/** An on/off control drawn over a checkbox. */
export const SETTINGS_SWITCH = 'h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-outline/30 transition-colors before:block before:h-5 before:w-5 before:translate-x-0.5 before:translate-y-0.5 before:rounded-full before:bg-white before:transition-transform checked:bg-badge checked:before:translate-x-[22px] disabled:opacity-50';
export const SETTINGS_VALUE = 'max-w-[50%] shrink-0 truncate text-sm font-normal text-on-surface-variant';

export function RowIcon({ Icon, danger }: { Icon: LucideIcon; danger?: boolean }) {
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${danger ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'}`}>
      <Icon size={20} />
    </span>
  );
}

/** The title with its line under it, only when there is something to explain. */
export function RowText({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block">{title}</span>
      {detail ? <span className="block text-[13px] font-normal leading-tight text-on-surface-variant">{detail}</span> : null}
    </span>
  );
}

export function SettingsRow(props: { testId: string; Icon: LucideIcon; title: string; value?: string; detail?: string; danger?: boolean; expanded?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} aria-expanded={props.expanded} onClick={props.onClick} className={`${SETTINGS_ROW} ${props.danger ? 'text-error' : ''}`}>
      <RowIcon Icon={props.Icon} danger={props.danger} />
      <RowText title={props.title} detail={props.detail} />
      {props.value ? <span className={SETTINGS_VALUE}>{props.value}</span> : null}
      <ChevronRight size={20} className={`shrink-0 text-on-surface-variant transition-transform ${props.expanded ? 'rotate-90' : ''}`} />
    </button>
  );
}

/** A row that is on or off, all of it the control. Without an icon, the rows of one subject (the group's permissions). */
export function SettingsSwitchRow(props: { testId?: string; switchId: string; Icon?: LucideIcon; title: string; detail?: ReactNode; checked: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <label data-testid={props.testId} className={`${SETTINGS_ROW} ${props.disabled ? '' : 'cursor-pointer'}`}>
      {props.Icon ? <RowIcon Icon={props.Icon} /> : null}
      <RowText title={props.title} detail={props.detail} />
      <input type="checkbox" role="switch" data-testid={props.switchId} checked={props.checked} disabled={props.disabled} onChange={props.onChange} className={SETTINGS_SWITCH} />
    </label>
  );
}

/** What ends or removes something, centered and in red, like the prototype's «Salir del canal». */
export const SETTINGS_DANGER = 'flex min-h-[58px] w-full items-center justify-center px-4 text-center text-[15px] font-bold text-error hover:bg-background disabled:opacity-60';

const DIVIDED = "[&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:left-16 [&>*+*]:before:right-0 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-outline/10 [&>*+*]:before:content-['']";

/** Rows that go together: one card, a fine line between them from where the text starts. */
export function SettingsCard({ children, testId }: { children: ReactNode; testId?: string }) {
  return <div data-testid={testId} className={`shrink-0 overflow-hidden rounded-[26px] bg-surface empty:hidden ${DIVIDED}`}>{children}</div>;
}
