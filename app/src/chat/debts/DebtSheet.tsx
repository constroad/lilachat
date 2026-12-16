import type { ReactNode } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { isLowWindow } from '../../ui/disposicion';
import { FocusedFieldProvider, useFocusedField } from '../../ui/form/useFocusedField';
import { Sheet } from '../../ui/Sheet';
import { TABULAR } from './DebtFields';

/** The sheet never reaches the very top: the chat behind stays in sight. */
const MAX_HEIGHT = '92%';

/** A sheet with a form of the debts (prototype `SHEETS.pago`): its title in the middle, its cards and its button, always in sight except on a turned phone, where it scrolls with the rest. */
export function DebtSheet(props: { testID: string; title: string; subtitle?: string; footer: ReactNode; onClose: () => void; children: ReactNode }) {
  const { content, scrollProps, tellFocus } = useFocusedField();
  const low = isLowWindow(useWindowDimensions().height);
  return (
    <Sheet visible onClose={props.onClose} keyboard="avoid" dragArea="handle" tone="background" maxHeight={MAX_HEIGHT} testID={props.testID}>
      <FocusedFieldProvider value={tellFocus}>
        <ScrollView {...scrollProps} style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          <View ref={content} collapsable={false} className="gap-3 px-3 pb-2">
            <View className="px-2">
              <Text accessibilityRole="header" className="text-center text-[20px] font-extrabold text-on-surface">{props.title}</Text>
              {props.subtitle ? <Text className="text-center text-[14px] leading-5 text-on-surface-variant" style={TABULAR}>{props.subtitle}</Text> : null}
            </View>
            {props.children}
            {low ? <View className="gap-1.5">{props.footer}</View> : null}
          </View>
        </ScrollView>
        {low ? null : <View className="gap-1.5 px-3 pt-1.5">{props.footer}</View>}
      </FocusedFieldProvider>
    </Sheet>
  );
}
