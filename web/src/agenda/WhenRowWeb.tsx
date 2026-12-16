import { useMemo, useState } from 'react';
import { Clock, CornerDownRight, X } from 'lucide-react';
import { formatClock, formatEventWhen, opcionesRapidas } from '@lilachat/shared';
import { ChoicePills } from '../ui/form/FormActions';
import { FormRow, ROW_CONTROL } from '../ui/form/FormCard';
import { aValorLocal } from './formularioDeRecordatorio';

const PAST = 'Esa hora ya pasó. Elige una que venga.';

type Props = {
  title: string;
  value: Date;
  onChange: (date: Date) => void;
  rowTestId: string;
  inputTestId: string;
  /** An end: no shortcuts (they count from now), only the hour when it is the day of the start, and it can be taken off. */
  endOf?: Date;
  onRemove?: () => void;
  /** One that repeats keeps ringing even if its first day went by. */
  pastAllowed?: boolean;
};

const valid = (date: Date) => !Number.isNaN(date.getTime());

/** When something happens, in a row as the app's `WhenRow`: what is chosen and, on a click, the shortcuts and the browser's own day and hour. */
export function WhenRowWeb(props: Props) {
  const { value, endOf, onChange } = props;
  const [open, setOpen] = useState(false);
  // Worked out on opening: on every render «En 1 hora» would keep moving.
  const shortcuts = useMemo(() => (open && !endOf ? opcionesRapidas(new Date()) : []), [open, endOf]);
  const written = valid(value);
  const past = written && !props.pastAllowed && value.getTime() < Date.now();
  const shown = !written ? 'Elegir' : endOf?.toDateString() === value.toDateString() ? formatClock(value) : formatEventWhen(value);
  const panel = open ? (
    <div className="flex flex-col gap-2 px-4 pb-4">
      {shortcuts.length > 0 ? (
        <ChoicePills
          label="Atajos"
          choices={shortcuts.map((one) => ({ key: one.id, label: one.etiqueta, testId: `atajo-${one.id}` }))}
          selected={shortcuts.filter((one) => one.fecha.getTime() === value.getTime()).map((one) => one.id)}
          onPress={(id) => {
            const chosen = shortcuts.find((one) => one.id === id);
            if (chosen) onChange(chosen.fecha);
          }}
        />
      ) : null}
      <input type="datetime-local" data-testid={props.inputTestId} aria-label={`${props.title}: día y hora`} value={written ? aValorLocal(value) : ''} onChange={(event) => onChange(new Date(event.target.value))} className={`${ROW_CONTROL} max-w-full self-start rounded-full bg-primary/[0.14] px-4 text-left`} />
    </div>
  ) : null;

  return (
    <div className="relative">
      <FormRow testId={props.rowTestId} Icon={endOf ? CornerDownRight : Clock} title={props.title} detail={past ? PAST : undefined} detailTone="error" value={shown} right={props.onRemove ? <span aria-hidden className="w-7" /> : undefined} expanded={open} onClick={() => setOpen((before) => !before)}>
        {panel}
      </FormRow>
      {/* Beside the row's button, not inside it: two controls. */}
      {props.onRemove ? <RemoveButton testId="btn-quitar-fin" label="Quitar la hora de fin" onClick={props.onRemove} className="absolute right-1.5 top-2.5" /> : null}
    </div>
  );
}

/** Takes off what the row beside it added, 44 for a finger. */
export function RemoveButton(props: { testId?: string; label: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} onClick={props.onClick} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-background ${props.className ?? ''}`}>
      <X size={18} />
    </button>
  );
}
