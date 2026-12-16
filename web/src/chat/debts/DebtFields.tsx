import { useRef } from 'react';
import { NotebookText, type LucideIcon } from 'lucide-react';
import { debtDayChoice, MAX_DEBT_NOTE, parseDebtMoney, type DebtCurrency } from '@lilachat/shared';
import { FormError, FormRow, FormText } from '../../ui/form/FormCard';
import { amountText, currencySymbol, todayKey } from './debtFormat';
import { startsOnField } from './useReturnFocus';

/** From this length the big figure steps down, so «125,000.00» fits a phone. */
const LONG_AMOUNT = 9;
const VERY_LONG_AMOUNT = 12;
const sizeOf = (length: number): string => (length > VERY_LONG_AMOUNT ? 'text-[28px]' : length > LONG_AMOUNT ? 'text-[38px]' : 'text-[46px]');
/** The room of the cursor, in letters. */
const CURSOR_ROOM = 0.5;
const widthFor = (value: string, placeholder: string) => ({ width: `${Math.max(value.length, placeholder.length) + CURSOR_ROOM}ch` });
/** A row whose field has the focus (prototype `.srow.act`). */
const ACTIVE_ROW = 'rounded-[20px] ring-inset focus-within:ring-2 focus-within:ring-primary';

/** The figure of the form, big and alone, edited in place. */
export function AmountField(props: { label: string; value: string; currency: DebtCurrency; invalid: boolean; errorId?: string; autoFocus?: boolean; onChange: (value: string) => void }) {
  const { value, onChange } = props;
  const format = () => {
    const cents = parseDebtMoney(value);
    if (cents) onChange(amountText(cents));
  };
  return (
    <label className="flex min-h-[64px] max-w-full cursor-text items-center justify-center gap-2 font-extrabold tabular-nums">
      <span className="shrink-0 text-2xl text-on-surface-variant">{currencySymbol(props.currency)}</span>
      <span className={`min-w-0 leading-none tracking-[-0.03em] ${sizeOf(value.length)}`}>
        <input
          data-testid="monto-deuda"
          aria-label={props.label}
          aria-invalid={props.invalid}
          aria-describedby={props.errorId}
          inputMode="decimal"
          autoComplete="off"
          autoFocus={props.autoFocus && startsOnField()}
          onFocus={(event) => event.currentTarget.select()}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={format}
          placeholder="0"
          style={widthFor(value, '0')}
          className="figure-field max-w-full bg-transparent py-1 caret-primary outline-none placeholder:text-on-surface-variant/60 aria-[invalid=true]:text-error"
        />
      </span>
    </label>
  );
}

type FieldRowProps = { testId: string; title: string; prefix?: string; value: string; placeholder: string; inputMode: 'decimal' | 'numeric'; maxLength?: number; onChange: (value: string) => void };

/** A number written at the right of its row; a tap anywhere on the row starts it. */
export function FieldRow(props: FieldRowProps) {
  return (
    <label data-flush="" className={`relative flex min-h-[64px] cursor-text items-center gap-3 px-5 py-2 ${ACTIVE_ROW}`}>
      <span className="min-w-0 flex-1 text-base font-semibold">{props.title}</span>
      <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold tabular-nums text-primary">
        {props.prefix ? <span>{props.prefix}</span> : null}
        <input data-testid={props.testId} aria-label={props.title} inputMode={props.inputMode} autoComplete="off" maxLength={props.maxLength} placeholder={props.placeholder} value={props.value} onFocus={(event) => event.currentTarget.select()} onChange={(event) => props.onChange(event.target.value)} style={widthFor(props.value, props.placeholder)} className="min-h-[44px] bg-transparent text-right caret-primary outline-none placeholder:text-on-surface-variant" />
      </span>
    </label>
  );
}

/** «Fecha … Hoy»: the browser's own calendar behind the row, from `min` on (a typed day before it is not taken). */
export function DayField(props: { label: string; value: string; min?: string; testId?: string; Icon?: LucideIcon; onChange: (day: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const flush = !props.Icon;
  const open = () => {
    try {
      input.current?.showPicker?.();
    } catch (error) {
      // Some browsers refuse it outside a tap: the field keeps the focus and takes the keyboard.
      console.warn('[debts] calendar refused:', error instanceof Error ? error.name : error);
    }
  };
  return (
    <div data-flush={flush ? '' : undefined} className={`relative ${ACTIVE_ROW}`}>
      <FormRow Icon={props.Icon} flush={flush} title={props.label} value={debtDayChoice(props.value, todayKey())} />
      <input ref={input} type="date" data-testid={props.testId ?? 'fecha-deuda'} aria-label={props.label} value={props.value} min={props.min} onClick={open} onChange={(event) => (props.min === undefined || event.target.value >= props.min) && props.onChange(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </div>
  );
}

export function NoteField(props: { value: string; onChange: (note: string) => void }) {
  return <FormText Icon={NotebookText} testId="nota-deuda" placeholder="Nota (opcional)" maxLength={MAX_DEBT_NOTE} value={props.value} onChange={(event) => props.onChange(event.target.value)} />;
}

/** The one line that says what is wrong, next to the button. */
export function FormProblem({ id, children }: { id?: string; children: string }) {
  return children ? <div id={id} className="mb-2"><FormError centered testId="error-deuda" text={children} /></div> : null;
}
