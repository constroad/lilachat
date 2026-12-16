import { Switch } from 'react-native';
import { useColores } from './tema';

/** El riel apagado: el contorno al 40 % (sufijo de alfa sobre el hex del token). */
const ALFA_DEL_RIEL_APAGADO = '66';

/**
 * The app's switch (FL13, audit §48). Android's colors drew a white track on a
 * white card when off. Off, a grey track and a dark knob; on, the solid accent
 * and a white knob in both modes (José 16/12, prototype: the dark knob got lost on dark).
 */
export function Interruptor(props: {
  value: boolean;
  onValueChange: (valor: boolean) => void;
  testID?: string;
  disabled?: boolean;
}) {
  const colores = useColores();
  return (
    <Switch
      testID={props.testID}
      value={props.value}
      onValueChange={props.onValueChange}
      disabled={props.disabled}
      trackColor={{ false: `${colores.outline}${ALFA_DEL_RIEL_APAGADO}`, true: colores.badge }}
      thumbColor={props.value ? colores['on-badge'] : colores['on-surface-variant']}
      ios_backgroundColor={`${colores.outline}${ALFA_DEL_RIEL_APAGADO}`}
    />
  );
}
