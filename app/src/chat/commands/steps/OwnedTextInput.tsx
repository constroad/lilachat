import { useRef } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { ownedText, receivedText, typedText } from './ownedText';

/**
 * A field that owns what is being typed. With `value` the native field got its text back on every key and its cursor
 * went to the start: correcting «112» to «400» left «00412» (E2E 16/12). What changes from outside (a reading, «+»,
 * a quick answer) mounts it again with the new text.
 */
export function OwnedTextInput({ value, onChangeText, ...input }: Omit<TextInputProps, 'value' | 'defaultValue' | 'onChangeText'> & { value: string; onChangeText: (text: string) => void }) {
  const owned = useRef(ownedText(value));
  const turn = useRef(0);
  const received = receivedText(owned.current, value);
  owned.current = received.owned;
  if (received.outside) turn.current += 1;
  return (
    <TextInput
      key={turn.current}
      defaultValue={value}
      onChangeText={(text) => {
        owned.current = typedText(owned.current, text);
        onChangeText(text);
      }}
      {...input}
    />
  );
}
