import { Pressable, Text } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { requestsFor, type ClientWorkspace } from '@lilachat/shared';
import { useColores } from '../ui/tema';

/**
 * Only the waiting requests stay on top of the list, for the admins (José
 * 30/10: the «Espacio de trabajo» section only took room). The directory,
 * members and settings already live in the Directorio and Ajustes tabs.
 * A Dali space shows it over its tabs too (16/12).
 */
export function PendingRequestsRow({ space, onOpen }: { space: ClientWorkspace; onOpen: () => void }) {
  const colors = useColores();
  const pending = requestsFor(space);
  if (pending === 0) return null;
  return (
    <Pressable testID="espacio-requests" onPress={onOpen} className="mx-3 mb-3 min-h-[46px] flex-row items-center gap-3 rounded-[23px] bg-primary/10 px-4">
      <Inbox size={18} color={colors.primary} />
      <Text className="flex-1 text-[15px] font-bold text-on-surface">Solicitudes</Text>
      <Text className="h-6 min-w-[24px] rounded-full bg-badge px-1.5 text-center text-[12px] font-bold leading-6 text-on-badge">{String(pending)}</Text>
    </Pressable>
  );
}
