import { Pressable, Text } from 'react-native';
import { CircleAlert } from 'lucide-react-native';
import { useColores } from '../ui/tema';

/** «No se envió · Toca para reintentar» under a message the server refused for good (FL8); in the chat and in a thread. */
export function FailedSendNotice(props: { testID: string; onPress: () => void; className?: string }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} onPress={props.onPress} className={`mt-1 min-h-[28px] flex-row items-center gap-1 ${props.className ?? ''}`}>
      <CircleAlert size={13} color={colors.error} />
      <Text className="text-[11px] text-error">No se envió · Toca para reintentar</Text>
    </Pressable>
  );
}
