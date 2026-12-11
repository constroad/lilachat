import { useRef, type ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { MAX_DEBT_NOTE, parseDebtMoney, type DebtCurrency } from '@lilachat/shared';
import { amountText, currencySymbol, dayFieldLabel } from './debtFormat';
import { FIELD } from './DebtParts';
import { startsOnField } from './useReturnFocus';

/** From this length the big figure steps down, so «125,000.00» fits a phone. */
const LONG_AMOUNT = 9;
const VERY_LONG_AMOUNT = 12;
const SIZES = { alone: ['text-[40px] leading-[48px]', 'text-[34px] leading-[42px]', 'text-[26px] leading-[34px]'], besideSomething: ['text-[34px] leading-[42px]', 'text-[26px] leading-[34px]', 'text-[20px] leading-[28px]'] } as const;
const sizeOf = (length: number, beside: boolean): string => SIZES[beside ? 'besideSomething' : 'alone'][length > VERY_LONG_AMOUNT ? 2 : length > LONG_AMOUNT ? 1 : 0];

/** The figure of the form, edited in place: the symbol and the number read as one. */
export function AmountField(props: { label: string; value: string; currency: DebtCurrency; invalid: boolean; errorId?: string; autoFocus?: boolean; onChange: (value: string) => void; children?: ReactNode }) {
  const { value, onChange } = props;
  const format = () => {
    const cents = parseDebtMoney(value);
    if (cents) onChange(amountText(cents));
  };
  return (
    <div className={`flex items-center gap-3 ${props.children ? 'justify-between' : 'justify-center'}`}>
      <label className={`flex min-w-0 cursor-text items-baseline gap-2 rounded-lg font-extrabold tabular-nums tracking-tight ${sizeOf(value.length, Boolean(props.children))}`}>
        <span className="shrink-0">{currencySymbol(props.currency)}</span>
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
          placeholder="0.00"
          style={{ width: `${Math.max(value.length, 4) + 0.5}ch` }}
          className="figure-field min-w-0 max-w-full border-b-2 border-transparent bg-transparent text-on-surface caret-primary outline-none placeholder:text-on-surface-variant/40 focus:border-primary/40 aria-[invalid=true]:text-error"
        />
      </label>
      {props.children}
    </div>
  );
}

/** «Fecha … Hoy, 10 dic»: the browser's own calendar behind the row, from `min` on (a typed day before it is not taken). */
export function DayField(props: { label: string; value: string; today: string; min?: string; testId?: string; onChange: (day: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    try {
      input.current?.showPicker?.();
    } catch (error) {
      // Some browsers refuse it outside a tap: the field keeps the focus and takes the keyboard.
      console.warn('[debts] calendar refused:', error instanceof Error ? error.name : error);
    }
  };
  return (
    <div className={`${FIELD} relative flex min-h-[48px] items-center gap-2 px-3.5 focus-within:border-primary`}>
      <span className="flex-1 font-medium text-on-surface-variant">{props.label}</span>
      <span className="font-semibold">{dayFieldLabel(props.value, props.today)}</span>
      <CalendarDays size={18} className="shrink-0 text-on-surface-variant" />
      <input ref={input} type="date" data-testid={props.testId ?? 'fecha-deuda'} aria-label={props.label} value={props.value} min={props.min} onClick={open} onChange={(event) => (props.min === undefined || event.target.value >= props.min) && props.onChange(event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
    </div>
  );
}

export function NoteField(props: { value: string; onChange: (note: string) => void }) {
  return <input data-testid="nota-deuda" aria-label="Nota (opcional)" placeholder="Nota (opcional)" maxLength={MAX_DEBT_NOTE} value={props.value} onChange={(event) => props.onChange(event.target.value)} className={`${FIELD} h-12 px-3.5`} />;
}

/** The one line that says what is wrong, next to the button. */
export function FormProblem({ id, children }: { id?: string; children: string }) {
  return children ? (
    <p id={id} role="alert" data-testid="error-deuda" className="mb-2 text-[13px] leading-5 text-error">
      {children}
    </p>
  ) : null;
}
