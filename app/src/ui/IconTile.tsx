import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useColores } from './tema';

/** What each kind of thing wears, always the same solid color (prototype `.ico` in Pendientes and Llamadas). */
const KIND_CLASS = { reminder: 'bg-avatar-1', checklist: 'bg-avatar-2', event: 'bg-avatar-5', call: 'bg-badge' } as const;

/** The square icon at the start of a row: 44 with 15 of corner, white on a solid color. */
export function IconTile({ Icon, kind }: { Icon: LucideIcon; kind: keyof typeof KIND_CLASS }) {
  const colors = useColores();
  return (
    <View className={`h-11 w-11 items-center justify-center rounded-[15px] ${KIND_CLASS[kind]}`}>
      <Icon size={22} color={colors[kind === 'call' ? 'on-badge' : 'on-avatar']} />
    </View>
  );
}
