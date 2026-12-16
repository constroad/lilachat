import type { ReactNode } from 'react';
import { tabRiseOf } from './clientTabMotion';

/**
 * The pieces every tab of a client's channel is drawn with in One UI on the web (José 15/12,
 * prototype `out_o9/v5`: `.card`, `.row`, `.ico`, `.st`, `.lbl2`, `.fc`): rounded cards on the
 * chat's background, rows of 66 px with a 44 px tile and a separator from 72 px. They only draw.
 */
/** The scrolling body of a tab, on the chat's background. */
export const TAB_SCROLL = 'min-h-0 flex-1 overflow-y-auto bg-chat-bg';
/** Prototype `tabBody`: padding 6 12 40, gap 12. */
export const TAB_BODY = 'mx-auto flex w-full max-w-3xl flex-col gap-3 px-3 pb-10 pt-1.5';
/** Prototype `.card`: surface, radius 26 (in dark, the lifted surface so it reads). */
export const TAB_CARD = 'overflow-hidden rounded-[26px] bg-surface dark:bg-surface-variant';
/** Prototype `.row`: min 66, gap 12, padding 10 16. */
export const TAB_ROW = 'flex min-h-[66px] w-full items-center gap-3 px-4 py-2.5 text-left';
/** Prototype `.t1` and `.t2`. */
export const ROW_TITLE = 'block truncate text-[16px] font-bold text-on-surface';
export const ROW_LINE = 'block truncate text-[14px] text-on-surface-variant';

/** Prototype `.fc`: a filter chip of 34 px; the one on is the theme's ink. */
export function FilterChip(props: { label: string; count?: number | string; on: boolean; onClick: () => void; testId: string; role?: 'tab' }) {
  return (
    <button type="button" role={props.role} data-testid={props.testId} aria-pressed={props.role ? undefined : props.on} aria-selected={props.role ? props.on : undefined} onClick={props.onClick} className={`flex h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[17px] border px-[13px] text-[13px] font-bold transition-transform active:scale-[0.975] ${props.on ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-on-surface/5'}`}>
      {props.label}
      {props.count !== undefined && props.count !== '' ? <span className={`text-[12px] font-extrabold tabular-nums ${props.on ? 'opacity-80' : 'text-primary'}`}>{props.count}</span> : null}
    </button>
  );
}

/** Prototype `.ico`: the 44 px tile at the start of a row. */
export function RowTile(props: { className: string; children: ReactNode }) {
  return <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-[15px] ${props.className}`}>{props.children}</span>;
}

/** Prototype `.st`: a state pill (11, extra bold). */
export function StatePill(props: { label: string; className: string; testId?: string }) {
  return <span data-testid={props.testId} className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-extrabold uppercase ${props.className}`}>{props.label}</span>;
}

/** Prototype `.lbl2`: a list's label over its card (12, extra bold, uppercase). */
export function TabLabel({ children }: { children: string }) {
  return <p className="px-1.5 pt-1 text-[12px] font-extrabold uppercase tracking-[0.06em] text-on-surface-variant">{children}</p>;
}

/** The line between two rows of a card, from 72 px (after the tile). */
export const RowSeparator = () => <span aria-hidden className="pointer-events-none absolute left-[72px] right-0 top-0 h-px bg-outline/15" />;

/** A row (or a box) that rises when the tab opens: 35 ms after the one before, only the first ten. */
export function Rise(props: { index: number; children: ReactNode; className?: string; testId?: string; as?: 'div' | 'li' | 'section' }) {
  const rise = tabRiseOf(props.index);
  const Tag = props.as ?? 'div';
  return <Tag data-testid={props.testId} className={`relative ${rise.className} ${props.className ?? ''}`} style={rise.style}>{props.children}</Tag>;
}
