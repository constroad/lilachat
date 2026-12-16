import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { UserX } from 'lucide-react-native';
import { NOT_CLIENT_LABEL, prospectNameOf, type ProspectView } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';

const ICON = 22;

/** What holding a prospect's row offers (José 16/12): taking someone who is not a client out without opening the chat. */
export function ProspectRowSheet(props: { prospect: ProspectView | null; onNotClient: (prospect: ProspectView) => void; onClose: () => void }) {
  const colors = useColores();
  const { onClose } = props;
  // The card keeps its name while it slides down.
  const last = useRef(props.prospect);
  if (props.prospect) last.current = props.prospect;
  const prospect = last.current;
  return (
    <Sheet visible={props.prospect !== null} onClose={onClose} testID="hoja-prospecto">
      {prospect ? (
        <>
          <Text numberOfLines={1} className="px-5 pb-2 text-[17px] font-bold text-on-surface">{prospectNameOf(prospect)}</Text>
          <Pressable
            testID="accion-no-es-cliente"
            accessibilityRole="button"
            onPress={() => {
              onClose();
              props.onNotClient(prospect);
            }}
            android_ripple={{ color: colors.outline }}
            className="min-h-[60px] flex-row items-center gap-4 px-5 py-2"
          >
            <UserX size={ICON} color={colors['on-surface']} />
            <View className="min-w-0 flex-1">
              <Text className="text-[15px] font-semibold text-on-surface">{NOT_CLIENT_LABEL}</Text>
              <Text className="text-[13px] text-on-surface-variant">Pasa a Chats y no avisa hasta que vuelva a escribir</Text>
            </View>
          </Pressable>
        </>
      ) : null}
    </Sheet>
  );
}
