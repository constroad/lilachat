import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { LIST_CARD, PHONE_SECTION_LABEL } from '../chat/phoneList/phoneListLayout';

/** A row of a card: 66 high, the text 72 from the edge, where its fine line starts (prototype `.row`, `.t1`, `.t2`). */
export const LIST_ROW = 'flex min-h-[66px] w-full items-center gap-3 px-4 py-2.5 text-left';
export const ROW_TITLE = 'text-base font-bold leading-6';
export const ROW_LINE = 'text-sm text-on-surface-variant';
export const ROW_TIME = 'shrink-0 text-xs text-on-surface-variant';
/** The round button at the end of a row (prototype `.ib`), 44 for a finger. */
export const ROW_BUTTON = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-primary hover:bg-primary/10';
/** A text link inside a row: 44 to the finger without taking that room. */
export const ROW_LINK = '-my-2 flex min-h-[44px] items-center gap-1.5 text-left text-[13px] font-bold text-primary hover:underline';

const EDGE_LINES = '[&>*+*]:border-t [&>*+*]:border-outline/15';
const CARD = {
  /** Rows with a picture: the line starts where the text does. */
  list: LIST_CARD,
  /** Rows without one, and the rows of a sheet (prototype `.acts`): from edge to edge. */
  plain: `overflow-hidden rounded-[26px] bg-surface ${EDGE_LINES}`,
  sheet: `overflow-hidden rounded-[22px] bg-surface ${EDGE_LINES}`,
} as const;

export function ListCard(props: { children: ReactNode; kind?: keyof typeof CARD; testId?: string }) {
  return <div data-testid={props.testId} className={`empty:hidden ${CARD[props.kind ?? 'list']}`}>{props.children}</div>;
}

/** The label over a card (prototype `.lbl`), with something at its right when there is. */
export function SectionLabel(props: { children: ReactNode; aside?: ReactNode; tone?: string }) {
  return (
    <div className={`flex items-center justify-between gap-2 px-2.5 pb-2 pt-1 ${PHONE_SECTION_LABEL}`}>
      <h3 className={`min-w-0 truncate ${props.tone ?? ''}`}>{props.children}</h3>
      {props.aside}
    </div>
  );
}

/** What a row is about, on a solid tone: one per kind, the same in «Pendientes», the calls and the «+» menu. */
export const TILE_TONE = {
  reminder: 'bg-avatar-1 text-on-avatar',
  checklist: 'bg-avatar-2 text-on-avatar',
  location: 'bg-avatar-2 text-on-avatar',
  poll: 'bg-avatar-4 text-on-avatar',
  event: 'bg-avatar-5 text-on-avatar',
  accent: 'bg-badge text-on-badge',
} as const;

export function RowTile(props: { tone: keyof typeof TILE_TONE; Icon?: LucideIcon; children?: ReactNode }) {
  return (
    <span aria-hidden className={`grid h-11 w-11 shrink-0 place-items-center rounded-[15px] ${TILE_TONE[props.tone]}`}>
      {props.Icon ? <props.Icon size={22} /> : props.children}
    </span>
  );
}

/** Rows on their way, each in its place. */
export function ListSkeleton(props: { rows?: number; testId?: string }) {
  return (
    <ListCard testId={props.testId}>
      {Array.from({ length: props.rows ?? 3 }, (_, index) => (
        <div key={index} className={`${LIST_ROW} animate-pulse`}>
          <span className="h-11 w-11 shrink-0 rounded-full bg-surface-variant" />
          <span className="h-4 w-2/5 rounded-full bg-surface-variant" />
        </div>
      ))}
    </ListCard>
  );
}

export const EmptyLine = (props: { children: ReactNode; testId?: string }) => <p data-testid={props.testId} className="px-4 py-10 text-center text-sm leading-5 text-on-surface-variant">{props.children}</p>;
