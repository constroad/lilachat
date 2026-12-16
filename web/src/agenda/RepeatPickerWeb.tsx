import { useState } from 'react';
import { Repeat, Minus, Plus, type LucideIcon } from 'lucide-react';
import { chooseRecurrence, describeRepeat, ETIQUETA_DE_REPETICION, formatClock, limaMonthDay, RECURRENCES, REPEAT_UNIT, REPEAT_WEEK, toggleRepeatDay, withEvery, type Recurrence, type RepeatRule } from '@lilachat/shared';
import { ChoicePills } from '../ui/form/FormActions';
import { FormRow } from '../ui/form/FormCard';

type RepeatProps = { recurrence: Recurrence; rule: RepeatRule | undefined; startsAt: Date; onChange: (recurrence: Recurrence, rule: RepeatRule | undefined) => void };

/**
 * «Repetir» on the web, a row like the app's (pending 65; prototype `precord`, 16/12): once, daily,
 * weekly on its days, monthly on its day or the last one, every N, and the sentence that says it.
 */
export function RepeatPickerWeb(props: RepeatProps) {
  const { recurrence, rule, startsAt, onChange } = props;
  const [open, setOpen] = useState(false);
  const choose = (next: Recurrence) => {
    setOpen(false);
    onChange(next, chooseRecurrence(next, rule, startsAt));
  };
  return (
    <FormRow testId="fila-repetir" Icon={Repeat} title="Repetir" value={ETIQUETA_DE_REPETICION[recurrence]} expanded={open} onClick={() => setOpen((before) => !before)}>
      {open ? (
        <div className="px-4 pb-3.5">
          <ChoicePills label="Repetir" choices={RECURRENCES.map((key) => ({ key, label: ETIQUETA_DE_REPETICION[key], testId: `repetir-${key}` }))} selected={[recurrence]} onPress={choose} />
        </div>
      ) : null}
      {recurrence === 'weekly' ? <WeekDays rule={rule} onChange={(next) => onChange('weekly', next)} /> : null}
      {recurrence === 'monthly' ? <MonthDay rule={rule} startsAt={startsAt} onChange={(next) => onChange('monthly', next)} /> : null}
      <Every {...props} />
    </FormRow>
  );
}

function WeekDays({ rule, onChange }: { rule: RepeatRule | undefined; onChange: (rule: RepeatRule) => void }) {
  return (
    <div role="group" aria-label="Días de la semana" className="flex justify-between px-3 pb-2">
      {REPEAT_WEEK.map(({ day, letter, name }) => {
        const on = Boolean(rule?.weekdays?.includes(day));
        const toggle = () => {
          const next = toggleRepeatDay(rule, day);
          if (next) onChange(next);
        };
        return (
          <button key={day} type="button" data-testid={`dia-${day}`} aria-label={name} aria-pressed={on} onClick={toggle} className="group grid h-11 flex-1 place-items-center">
            <span className={`grid h-10 w-10 place-items-center rounded-full text-sm font-bold ${on ? 'bg-on-surface text-surface' : 'text-on-surface-variant group-hover:bg-background'}`}>{letter}</span>
          </button>
        );
      })}
    </div>
  );
}

function MonthDay({ rule, startsAt, onChange }: { rule: RepeatRule | undefined; startsAt: Date; onChange: (rule: RepeatRule) => void }) {
  const valid = !Number.isNaN(startsAt.getTime());
  const day = valid ? { day: limaMonthDay(startsAt) } : {};
  const choices = [
    { value: 'same', label: valid ? `El día ${limaMonthDay(startsAt)} de cada mes` : 'El mismo día de cada mes' },
    { value: 'last', label: 'El último día del mes (28, 29, 30 o 31)' },
  ] as const;
  return (
    <div role="radiogroup" aria-label="Día del mes" className="pb-1">
      {choices.map(({ value, label }) => (
        <label key={value} className="flex min-h-[44px] cursor-pointer items-center gap-3 px-4 text-[15px] hover:bg-background/60">
          <span className="grid w-9 shrink-0 place-items-center">
            <input type="radio" name="mensual" data-testid={`mensual-${value}`} checked={(rule?.monthDay ?? 'same') === value} onChange={() => onChange({ ...rule, monthDay: value, ...day })} className="h-5 w-5 accent-primary" />
          </span>
          {label}
        </label>
      ))}
    </div>
  );
}

/** «Cada 2 semanas», and the whole rule in a sentence. */
function Every({ recurrence, rule, startsAt, onChange }: RepeatProps) {
  const unit = REPEAT_UNIT[recurrence];
  if (!unit) return null;
  const every = rule?.every ?? 1;
  const summary = Number.isNaN(startsAt.getTime()) ? '' : describeRepeat(recurrence, rule, formatClock(startsAt), limaMonthDay(startsAt));
  return (
    <div className="px-4 pb-3.5">
      <div className="flex items-center gap-1 text-[15px]">
        <span className="min-w-0 flex-1">{every === 1 ? `Cada ${unit[0]}` : `Cada ${every} ${unit[1]}`}</span>
        <Step testId="cada-menos" label="Menos" Icon={Minus} onClick={() => onChange(recurrence, withEvery(rule, every - 1))} />
        <span data-testid="cada-valor" className="min-w-7 text-center text-base font-bold tabular-nums">{every}</span>
        <Step testId="cada-mas" label="Más" Icon={Plus} onClick={() => onChange(recurrence, withEvery(rule, every + 1))} />
      </div>
      {summary ? <p data-testid="resumen-repetir" className="mt-1 text-[13px] leading-[18px] text-on-surface-variant">{summary}</p> : null}
    </div>
  );
}

function Step({ testId, label, Icon, onClick }: { testId: string; label: string; Icon: LucideIcon; onClick: () => void }) {
  return (
    <button type="button" data-testid={testId} aria-label={label} onClick={onClick} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-background hover:bg-surface-variant">
      <Icon size={18} />
    </button>
  );
}
