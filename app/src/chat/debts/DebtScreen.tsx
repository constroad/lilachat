import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ArrowLeft } from 'lucide-react-native';
import { Modal } from '../../ui/Modal';
import { ANCHO_MAXIMO_DE_CONTENIDO } from '../../ui/disposicion';
import { useMargenes } from '../../ui/useMargenes';
import { useColores } from '../../ui/tema';

/** Turned or on a tablet everything stays in one readable column, clear of the side buttons. */
export const COLUMN = { width: '100%', maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' } as const;

/**
 * A full screen of the debts: arrow, title with its subtitle, one action on the
 * right, the body, and a footer that rises with the keyboard.
 */
export function DebtScreen(props: { title: string; subtitle?: string; testID: string; right?: ReactNode; footer?: ReactNode; onBack: () => void; children: ReactNode }) {
  const colors = useColores();
  const margins = useMargenes();
  return (
    <Modal visible animationType="slide" onRequestClose={props.onBack}>
      {/* Edge to edge the window does not shrink with the keyboard. */}
      <KeyboardAvoidingView testID={props.testID} behavior="padding" style={{ flex: 1, backgroundColor: colors.background }}>
        <View className="min-h-[56px] flex-row items-center gap-1 px-2 pb-2" style={[COLUMN, { paddingTop: margins.cabecera }]}>
          <Pressable testID={`${props.testID}-volver`} accessibilityLabel="Volver" onPress={props.onBack} className="h-12 w-12 items-center justify-center rounded-full">
            <ArrowLeft size={22} color={colors['on-surface']} />
          </Pressable>
          <View className="min-w-0 flex-1">
            <Text accessibilityRole="header" className="text-[20px] font-bold text-on-surface" numberOfLines={1}>{props.title}</Text>
            {props.subtitle ? <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{props.subtitle}</Text> : null}
          </View>
          {props.right}
        </View>
        <View className="flex-1" style={COLUMN}>{props.children}</View>
        {props.footer ? <View className="px-4 pt-2" style={[COLUMN, { paddingBottom: margins.pie + 12 }]}>{props.footer}</View> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}
