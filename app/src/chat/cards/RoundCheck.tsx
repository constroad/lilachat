import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useColores } from '../../ui/tema';

/** My vote, a task done (prototype `check_circle`): filled in the accent, or an empty ring. */
export function RoundCheck({ on, dim }: { on: boolean; /** It cannot be touched by me. */ dim?: boolean }) {
  const colors = useColores();
  return (
    <View className={`h-[22px] w-[22px] items-center justify-center rounded-full ${on ? 'bg-primary' : 'border-2 border-on-surface-variant/70'} ${dim ? 'opacity-40' : ''}`}>
      {on ? <Check size={14} color={colors['on-primary']} strokeWidth={3.5} /> : null}
    </View>
  );
}
