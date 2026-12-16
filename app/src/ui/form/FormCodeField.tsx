import { useState, type ReactNode } from 'react';
import { TextInput, View } from 'react-native';
import { useColores } from '../tema';
import { useTellFocus } from './useFocusedField';

/** A code alone in its card (José 16/12, prototype `unirse`): big once it has something, with the accent when it is good and the error's red when it is not. */
export function FormCodeField(props: { testID: string; value: string; placeholder: string; valid: boolean; refused: boolean; right?: ReactNode; onChange: (value: string) => void }) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const [focused, setFocused] = useState(false);
  const ring = props.refused ? 'border-error' : props.valid || focused ? 'border-primary' : 'border-transparent';
  return (
    <View className={`min-h-[68px] flex-row items-center gap-3 rounded-3xl border-2 bg-surface px-5 ${ring}`}>
      <TextInput
        testID={props.testID}
        accessibilityLabel={props.placeholder}
        value={props.value}
        onChangeText={props.onChange}
        onFocus={() => {
          setFocused(true);
          tellFocus();
        }}
        onBlur={() => setFocused(false)}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder={props.placeholder}
        placeholderTextColor={colors['on-surface-variant']}
        className={`min-h-[60px] min-w-0 flex-1 p-0 text-on-surface ${props.value ? 'text-[22px] font-extrabold tracking-wider' : 'text-[17px] font-medium'}`}
      />
      {props.right}
    </View>
  );
}
