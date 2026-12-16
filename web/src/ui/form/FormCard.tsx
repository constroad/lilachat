import type { InputHTMLAttributes, ReactNode, Ref, TextareaHTMLAttributes } from 'react';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { SETTINGS_SWITCH } from '../SettingsRow';

/** Between rows: from where the text starts, or inset at both sides beside a `flush` row (a text field, a row without an icon). */
const LINES =
  "[&>*+*]:relative [&>*+*]:before:pointer-events-none [&>*+*]:before:absolute [&>*+*]:before:left-16 [&>*+*]:before:right-0 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-outline/15 [&>*+*]:before:content-[''] [&>*+[data-flush]]:before:left-5 [&>*+[data-flush]]:before:right-5 [&>[data-flush]+*]:before:left-5 [&>[data-flush]+*]:before:right-5";

/** The rows of a form in one card (José 16/12, prototype `out_o9/v9`; the APK's are in `app/src/ui/form`). */
export function FormCard({ children, testId, className = '' }: { children: ReactNode; testId?: string; className?: string }) {
  return <div data-testid={testId} className={`shrink-0 overflow-hidden rounded-[26px] bg-surface empty:hidden ${LINES} ${className}`}>{children}</div>;
}

/** What a form's page holds: cards 12 apart. */
export const FormStack = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`flex flex-col gap-3 ${className}`}>{children}</div>;

export function RowCircle({ Icon, children }: { Icon?: LucideIcon; children?: ReactNode }) {
  return <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary">{Icon ? <Icon size={20} /> : children}</span>;
}

const ROW = 'flex min-h-[64px] w-full items-center gap-3 py-2 text-left';
const rowSide = (flush?: boolean) => (flush ? 'px-5' : 'px-4');

type FormRowProps = {
  /** A row that adds one more («Agregar opción»). */
  titleTone?: 'accent';
  testId?: string;
  Icon?: LucideIcon;
  leading?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  detailTone?: 'muted' | 'error';
  value?: ReactNode;
  valueTone?: 'accent' | 'muted';
  right?: ReactNode;
  chevron?: boolean;
  flush?: boolean;
  label?: string;
  disabled?: boolean;
  expanded?: boolean;
  onClick?: () => void;
  /** Under the row, in the same card. */
  children?: ReactNode;
};

/** A row: its icon, what it is and, at the right, what it is set to. `right` may hold a control of its own: then the row is not a button. */
export function FormRow(props: FormRowProps) {
  const line = (
    <>
      {props.leading ?? (props.Icon ? <RowCircle Icon={props.Icon} /> : null)}
      <span className="min-w-0 flex-1">
        <span className={`block break-words text-base leading-snug ${props.titleTone === 'accent' ? 'font-bold text-primary' : 'font-semibold'}`}>{props.title}</span>
        {props.detail ? <span className={`block text-[13px] leading-[18px] ${props.detailTone === 'error' ? 'font-bold text-error' : 'text-on-surface-variant'}`}>{props.detail}</span> : null}
      </span>
      {props.value ? <span className={`max-w-[58%] shrink-0 truncate text-right text-[15px] ${props.valueTone === 'muted' ? 'text-on-surface-variant' : 'font-bold text-primary'}`}>{props.value}</span> : null}
      {props.right}
      {props.chevron ? <ChevronRight size={20} className="shrink-0 text-on-surface-variant" /> : null}
    </>
  );
  const flush = props.flush || !(props.Icon || props.leading);
  const look = `${ROW} ${rowSide(flush)}`;
  return (
    <div data-flush={flush ? '' : undefined}>
      {props.onClick ? (
        <button type="button" data-testid={props.testId} aria-label={props.label} aria-expanded={props.expanded} disabled={props.disabled} onClick={props.onClick} className={`${look} hover:bg-background/60 disabled:opacity-50`}>
          {line}
        </button>
      ) : (
        <div data-testid={props.testId} className={look}>{line}</div>
      )}
      {props.children}
    </div>
  );
}

/** A row that is on or off, all of it the control. */
export function FormSwitch(props: { testId: string; Icon?: LucideIcon; title: string; detail?: ReactNode; value: boolean; disabled?: boolean; flush?: boolean; onChange: (value: boolean) => void }) {
  const flush = props.flush || !props.Icon;
  return (
    <label data-flush={flush ? '' : undefined} className={`${ROW} ${rowSide(flush)} ${props.disabled ? 'opacity-50' : 'cursor-pointer hover:bg-background/60'}`}>
      {props.Icon ? <RowCircle Icon={props.Icon} /> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-snug">{props.title}</span>
        {props.detail ? <span className="block text-[13px] leading-[18px] text-on-surface-variant">{props.detail}</span> : null}
      </span>
      <input type="checkbox" role="switch" data-testid={props.testId} checked={props.value} disabled={props.disabled} onChange={() => props.onChange(!props.value)} className={SETTINGS_SWITCH} />
    </label>
  );
}

/** Its size comes from the row: a touch browser sets every field to 16 px (`index.css`), `figure-field` keeps it over that. */
const FIELD = 'figure-field block w-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-on-surface-variant';
const FIELD_SIZE = { big: 'min-h-[68px] py-3 font-extrabold tracking-tight placeholder:font-bold', normal: 'min-h-[60px] py-3 font-semibold placeholder:font-medium' } as const;
const ROW_SIZE = { big: 'text-[21px]', normal: 'text-[17px]' } as const;

type FormTextProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & { testId: string; /** The first field: what the thing is called. */ big?: boolean; Icon?: LucideIcon; /** Instead of the icon: the number of an option. */ leading?: ReactNode; right?: ReactNode; inputRef?: Ref<HTMLInputElement> };

/** A text field that is a row of the card: no box and no label over it; what it asks is its placeholder, and its name for a screen reader. */
export function FormText({ testId, big, Icon, leading, right, inputRef, className = '', ...input }: FormTextProps) {
  const size = big ? 'big' : 'normal';
  return (
    <div data-flush={Icon || leading ? undefined : ''} className={`flex items-center gap-3 focus-within:bg-primary/[0.03] ${ROW_SIZE[size]} ${Icon || leading ? 'px-4' : 'px-5'}`}>
      {leading ?? (Icon ? <RowCircle Icon={Icon} /> : null)}
      <input aria-label={input.placeholder} {...input} ref={inputRef} data-testid={testId} className={`${FIELD} ${FIELD_SIZE[size]} ${className}`} />
      {right}
    </div>
  );
}

/** The same field for more than a line; it grows with what is written. */
export function FormArea({ testId, className = '', ...area }: TextareaHTMLAttributes<HTMLTextAreaElement> & { testId: string }) {
  return (
    <div data-flush="" className={`px-5 focus-within:bg-primary/[0.03] ${ROW_SIZE.normal}`}>
      <textarea aria-label={area.placeholder} rows={1} {...area} data-testid={testId} className={`${FIELD} ${FIELD_SIZE.normal} max-h-40 resize-none [field-sizing:content] ${className}`} />
    </div>
  );
}

/** The right side of a row that is the browser's own date, time or list: no box, the accent of «this can be changed». */
export const ROW_CONTROL = 'min-h-[44px] max-w-[62%] shrink-0 cursor-pointer bg-transparent text-right text-[15px] font-bold text-primary outline-none focus-visible:underline';

/** Over a card: what it holds, and how many. */
export function FormLabel({ children, count, testId, as: Tag = 'h3' }: { children: ReactNode; count?: number; testId?: string; as?: 'h2' | 'h3' }) {
  return (
    <Tag data-testid={testId} className="px-2 pt-2.5 text-[15px] font-extrabold">
      {children}
      {count !== undefined ? <span className="ml-1.5 font-semibold text-on-surface-variant">{count}</span> : null}
    </Tag>
  );
}

export function FormError({ text, testId, centered }: { text?: string | null; testId?: string; centered?: boolean }) {
  return text ? <p role="alert" data-testid={testId} className={`px-2 text-sm font-bold leading-5 text-error ${centered ? 'text-center' : ''}`}>{text}</p> : null;
}

/** A quiet line under a card, with a small icon: centered, the icon goes with the words when they wrap. */
export function FormHint({ children, Icon, testId, align = 'center' }: { children: ReactNode; Icon?: LucideIcon; testId?: string; align?: 'center' | 'left' }) {
  const centered = align === 'center';
  return (
    <p data-testid={testId} className={`px-3 py-1.5 text-[13px] leading-[18px] text-on-surface-variant ${centered ? 'text-balance text-center' : 'flex items-center gap-2'}`}>
      {Icon ? <Icon size={16} className={centered ? '-mt-0.5 mr-2 inline' : 'shrink-0'} aria-hidden /> : null}
      <span className="min-w-0">{children}</span>
    </p>
  );
}
