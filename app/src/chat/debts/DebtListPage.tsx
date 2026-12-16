import type { ReactNode } from 'react';
import { View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { ArrowLeft } from 'lucide-react-native';
import { HeaderAction } from '../../ui/form/FormPage';
import { Modal } from '../../ui/Modal';
import { ANCHO_MAXIMO_DE_CONTENIDO } from '../../ui/disposicion';
import { useMargenes } from '../../ui/useMargenes';

/** Turned or on a tablet everything stays in one readable column, clear of the side buttons. */
export const COLUMN = { width: '100%', maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' } as const;
/** The sides of its list: `CardSlice` adds its own 12. */
export const LIST_SIDE = 4;

/** `FormPage` for a virtualized list: the same header, and the list brings its own scroll with the title as its head. */
export function DebtListPage(props: { testID: string; actions?: ReactNode; onBack: () => void; children: ReactNode }) {
  const margins = useMargenes();
  return (
    <Modal visible animationType="slide" onRequestClose={props.onBack}>
      <KeyboardAvoidingView testID={props.testID} behavior="padding" className="flex-1 bg-background" style={{ flex: 1 }}>
        <View className="min-h-[56px] flex-row items-center px-2" style={{ paddingTop: margins.cabecera }}>
          <HeaderAction testID={`${props.testID}-volver`} label="Volver" Icon={ArrowLeft} onPress={props.onBack} />
          <View className="flex-1" />
          {props.actions}
        </View>
        <View className="flex-1" style={COLUMN}>{props.children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
