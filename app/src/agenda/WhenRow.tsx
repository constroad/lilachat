import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Clock, CornerDownRight, X } from 'lucide-react-native';
import { formatClock, formatEventWhen, opcionesRapidas } from '@lilachat/shared';
import { ChoicePills } from '../ui/form/FormActions';
import { FormRow } from '../ui/form/FormCard';
import { useNativeDatePicker } from '../ui/SelectorDeCuando';
import { useColores } from '../ui/tema';

const DAY = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
const PAST = 'Esa hora ya pasó. Elige una que venga.';

type WhenRowProps = {
  title: string;
  value: Date;
  onChange: (date: Date) => void;
  /** For the `testID`s: the start and the end live in the same form. */
  prefix: string;
  /** An end: no shortcuts (they count from now), only the hour when it is the day of the start, and it can be taken off. */
  endOf?: Date;
  onRemove?: () => void;
  /** One that repeats keeps ringing even if its first day went by. */
  pastAllowed?: boolean;
};

/**
 * When something happens, in a row (prototype `.srow`, 16/12): what is chosen at its right and, on a
 * tap, the shortcuts and the day and the hour, which open the system's picker.
 */
export function WhenRow(props: WhenRowProps) {
  const { value, endOf, prefix, onChange } = props;
  const [open, setOpen] = useState(false);
  const { pick, picker } = useNativeDatePicker(value, onChange);
  // Worked out on opening: on every render «En 1 hora» would keep moving.
  const shortcuts = useMemo(() => (open && !endOf ? opcionesRapidas(new Date()) : []), [open, endOf]);
  const past = !props.pastAllowed && value.getTime() < Date.now();
  const sameDay = endOf?.toDateString() === value.toDateString();

  return (
    <FormRow
      testID={`${prefix}-fila`}
      Icon={endOf ? CornerDownRight : Clock}
      title={props.title}
      detail={past ? PAST : undefined}
      detailTone="error"
      value={sameDay ? formatClock(value) : formatEventWhen(value)}
      valueTestID={`${prefix}-valor`}
      accessibilityLabel={`${props.title}: ${formatEventWhen(value)}`}
      onPress={() => setOpen((before) => !before)}
      right={props.onRemove ? <RemoveButton testID="btn-quitar-fin" label="Quitar la hora de fin" onPress={props.onRemove} /> : undefined}
    >
      {open ? (
        <View className="gap-2 px-4 pb-4">
          {shortcuts.length > 0 ? (
            <ChoicePills
              choices={shortcuts.map((one) => ({ key: one.id, label: one.etiqueta, testID: `${prefix}-atajo-${one.id}` }))}
              selected={shortcuts.filter((one) => one.fecha.getTime() === value.getTime()).map((one) => one.id)}
              onPress={(id) => {
                const chosen = shortcuts.find((one) => one.id === id);
                if (chosen) onChange(chosen.fecha);
              }}
            />
          ) : null}
          <ChoicePills
            grows
            tone="tint"
            choices={[
              { key: 'date', label: DAY.format(value).replace('.', ''), testID: `${prefix}-fecha`, accessibilityLabel: 'Elegir el día' },
              { key: 'time', label: formatClock(value), testID: `${prefix}-hora`, accessibilityLabel: 'Elegir la hora' },
            ]}
            selected={['date', 'time']}
            onPress={pick}
          />
        </View>
      ) : null}
      {picker}
    </FormRow>
  );
}

/** Takes off what the row beside it added, 44 for a finger. */
export function RemoveButton({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="-mr-2.5 h-11 w-11 items-center justify-center">
      <X size={18} color={colors['on-surface-variant']} />
    </Pressable>
  );
}
