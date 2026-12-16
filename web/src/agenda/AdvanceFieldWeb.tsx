import { useState } from 'react';
import { advanceChips, advanceShort, advanceToMinutes, ADVANCE_FULL_TEXT, ADVANCE_INVALID_TEXT, MAX_ADVANCES, toggleAdvance, type AdvanceUnit } from '@lilachat/shared';
import { ChoicePills, TextLink } from '../ui/form/FormActions';

const UNITS: { value: AdvanceUnit; label: string }[] = [
  { value: 'min', label: 'minutos' },
  { value: 'h', label: 'horas' },
  { value: 'dia', label: 'días' },
];
/** «Otro» among the minutes: no advance is worth it. */
const OTHER = -1;
const FIELD = 'h-11 rounded-full bg-background px-4 text-base font-bold outline-none focus-visible:ring-2 focus-visible:ring-primary';

type AdvanceProps = { value: number[]; onChange: (next: number[]) => void; /** A task only rings before: its field does not promise the hour. */ ringsAtHour?: boolean };

/**
 * «Avisar antes» of a reminder (José 25/10; prototype `.pills`, 16/12): the usual advances — several
 * can be on at once — and «Otro» for a custom amount. The same as the app's (`AdvanceField`).
 */
export function AdvanceFieldWeb(props: AdvanceProps) {
  const { value, onChange } = props;
  const [custom, setCustom] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <ChoicePills
        label="Avisar antes"
        choices={[...advanceChips(value).map((minutes) => ({ key: minutes, label: advanceShort(minutes), testId: `aviso-${minutes}` })), { key: OTHER, label: 'Otro', testId: 'aviso-otro' }]}
        selected={custom ? [...value, OTHER] : value}
        onPress={(minutes) => (minutes === OTHER ? setCustom((before) => !before) : onChange(toggleAdvance(value, minutes)))}
      />
      {custom ? <CustomAdvance value={value} onChange={onChange} onDone={() => setCustom(false)} /> : null}
      {props.ringsAtHour === false ? null : <p className="text-[13px] text-on-surface-variant">{value.length === 0 ? 'Sin aviso previo: solo suena a la hora.' : 'Suena antes y también a la hora.'}</p>}
    </div>
  );
}

function CustomAdvance({ value, onChange, onDone }: AdvanceProps & { onDone: () => void }) {
  const [amount, setAmount] = useState('');
  const [unit, setUnit] = useState<AdvanceUnit>('min');
  const [error, setError] = useState('');
  const add = () => {
    const minutes = advanceToMinutes(Number(amount), unit);
    if (minutes === null || amount.trim() === '') return setError(ADVANCE_INVALID_TEXT);
    if (value.length >= MAX_ADVANCES && !value.includes(minutes)) return setError(ADVANCE_FULL_TEXT);
    if (!value.includes(minutes)) onChange(toggleAdvance(value, minutes));
    onDone();
  };
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          data-testid="aviso-otro-cantidad"
          autoFocus
          inputMode="numeric"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value.replace(/\D/g, ''));
            setError('');
          }}
          placeholder="30"
          aria-label="Cantidad de tiempo antes"
          className={`w-20 text-center ${FIELD}`}
        />
        <select data-testid="aviso-otro-unidad" value={unit} onChange={(event) => setUnit(event.target.value as AdvanceUnit)} aria-label="Unidad" className={FIELD}>
          {UNITS.map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
        </select>
        <TextLink testId="aviso-otro-agregar" tone="accent" onClick={add}>Agregar</TextLink>
      </div>
      {error ? <p role="alert" className="mt-1 text-[13px] font-bold text-error">{error}</p> : null}
    </div>
  );
}
