import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import type { Rsvp } from '@lilachat/shared';
import { useColores } from '../ui/tema';

const ANSWERS: { value: Rsvp; label: string }[] = [
  { value: 'yes', label: 'Voy' },
  { value: 'maybe', label: 'Tal vez' },
  { value: 'no', label: 'No voy' },
];

/**
 * «Voy / Tal vez / No voy» (prototype `.rs`, 16/12): the chosen one is filled. The same in the event's
 * detail and on its card in the chat; `on` says what they sit on, so the others still read as buttons.
 */
export function BotonesDeRsvp(props: {
  eventId: string;
  elegido?: Rsvp | null;
  /** The answer on its way: it carries the spinner. */
  enviando?: Rsvp | null;
  onResponder: (rsvp: Rsvp) => void;
  on?: 'card' | 'ground';
}) {
  const colors = useColores();
  return (
    <View className="flex-row gap-2">
      {ANSWERS.map(({ value, label }) => {
        const chosen = props.elegido === value;
        return (
          <Pressable
            key={value}
            testID={`rsvp-${props.eventId}-${value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: chosen }}
            onPress={() => props.onResponder(value)}
            className={`min-h-[46px] flex-1 flex-row items-center justify-center gap-1.5 rounded-full px-2 ${chosen ? 'bg-on-surface' : props.on === 'ground' ? 'bg-surface' : 'bg-background'}`}
          >
            {props.enviando === value ? <ActivityIndicator size="small" color={chosen ? colors.surface : colors['on-surface']} /> : null}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} className={`shrink text-[14px] font-bold ${chosen ? 'text-surface' : 'text-on-surface'}`}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
