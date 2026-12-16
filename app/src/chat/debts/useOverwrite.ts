import { useRef } from 'react';
import type { TextInput } from 'react-native';
import { useTellFocus } from '../../ui/form/useFocusedField';

/**
 * A field written over itself: on focus, once, everything in it gets selected,
 * so the first digit replaces what came prefilled. Never with
 * `selectTextOnFocus`: on Android it selects again after the first key when the
 * field changes size, and the second digit erases the first (1000.50 → 000.50).
 */
export function useOverwrite(value: string) {
  const ref = useRef<TextInput>(null);
  const tellFocus = useTellFocus();
  return {
    ref,
    onFocus: () => {
      if (value) ref.current?.setSelection(0, value.length);
      tellFocus();
    },
  };
}
