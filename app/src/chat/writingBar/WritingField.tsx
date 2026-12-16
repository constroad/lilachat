import { useEffect, useRef } from 'react';
import { TextInput, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useColores } from '../../ui/tema';
import { useChatFont } from '../../ui/chatFont';
import { emptyFieldHeight } from './useFieldCollapse';
import type { WritingFieldState } from './useWritingField';
import type { BarTone } from './WritingBar';

/** José 13/11: how much of the screen a long text may take before the field scrolls. */
const FIELD_MAX_SHARE = 0.3;
const MEDIA_INK = { text: 'white', hint: 'rgba(255,255,255,0.6)' } as const;

/**
 * The text box inside the pill, the same everywhere (`useWritingField`): 50 dp
 * with one line, like the round buttons beside it, and it grows with the text.
 */
export function WritingField(props: {
  field: WritingFieldState;
  testID: string;
  placeholder: string;
  /** Only what the person types, not what the app writes. */
  onTyped?: (text: string) => void;
  /** The caret moved: what is written and where it is, for «@» and «:». */
  onCaret?: (text: string, caret: number) => void;
  onFocusChange?: (focused: boolean) => void;
  autoFocus?: boolean;
  tone?: BarTone;
}) {
  const { field, onFocusChange } = props;
  const { view } = field;
  const colors = useColores();
  // One point above the bubble (16 at Mediana).
  const font = useChatFont();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const onMedia = props.tone === 'media';
  const leave = useRef(view.leave);
  leave.current = view.leave;
  useEffect(() => () => leave.current(), []);
  return (
    <Animated.View className="min-w-0 flex-1 justify-end" style={view.collapseStyle}>
      <TextInput
        key={view.mount.version}
        ref={field.input}
        testID={props.testID}
        defaultValue={view.mount.text}
        autoFocus={props.autoFocus === true || view.mount.focus}
        onFocus={() => {
          onFocusChange?.(true);
          view.placeOnFocus();
        }}
        onBlur={() => onFocusChange?.(false)}
        onSelectionChange={(event) => {
          view.moveCaret(event);
          props.onCaret?.(field.latest(), event.nativeEvent.selection.end);
        }}
        onChange={view.onChange}
        onChangeText={(text) => {
          view.onChangeText(text);
          props.onTyped?.(text);
        }}
        placeholder={props.placeholder}
        placeholderTextColor={onMedia ? MEDIA_INK.hint : colors.outline}
        multiline
        // 50, the height of the round buttons (FL13: with less, Android's multiline grew and they misaligned).
        className="min-h-[50px] min-w-0 py-3 pr-2 text-on-surface"
        style={{
          fontSize: font.size + 1,
          ...(onMedia ? { color: MEDIA_INK.text } : {}),
          ...(view.pinned ? { minHeight: view.pinned } : {}),
          // Empty is one line, said: emptied by the app, the native field kept the height of the text it had.
          maxHeight: field.shape.vacio ? (view.pinned ?? emptyFieldHeight(font.line, fontScale)) : Math.round(windowHeight * FIELD_MAX_SHARE),
        }}
      />
    </Animated.View>
  );
}
