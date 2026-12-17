import { useRef, type Ref } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { ownedText, receivedText, typedText } from './ownedText';

/** Android gives every field 4 dp at its sides: its text was out of line with the rest of the card. */
const NO_INSET = { paddingHorizontal: 0 };

/**
 * A field that owns what is being typed. With `value` the native field got its text back on every key and its cursor
 * went to the start: correcting «112» to «400» left «00412» (E2E 16/12). What changes from outside (a reading, «+»,
 * a quick answer) mounts it again with the new text.
 */
export function OwnedTextInput({ value, onChangeText, style, inputRef, inset, ...input }: Omit<TextInputProps, 'value' | 'defaultValue' | 'onChangeText'> & { inputRef?: Ref<TextInput>; /** A box with its own padding keeps it. */ inset?: boolean; value: string; onChangeText: (text: string) => void }) {
  const owned = useRef(ownedText(value));
  const turn = useRef(0);
  const received = receivedText(owned.current, value);
  owned.current = received.owned;
  if (received.outside) turn.current += 1;
  return (
    <TextInput
      key={turn.current}
      ref={inputRef}
      defaultValue={owned.current.mountedWith}
      onChangeText={(text) => {
        owned.current = typedText(owned.current, text);
        onChangeText(text);
      }}
      {...input}
      style={inset ? style : [NO_INSET, style]}
    />
  );
}
