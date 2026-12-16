import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Keyboard, TextInput, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View } from 'react-native';
import { scrollToShow } from './scrollToShow';

const ROOM = 16;

/** A field of the form tells it got the focus: from one to the next the keyboard does not move, so nothing else would. */
const FocusedFieldContext = createContext<() => void>(() => undefined);
export const FocusedFieldProvider = FocusedFieldContext.Provider;
export const useTellFocus = () => useContext(FocusedFieldContext);

/**
 * The field being written stays above the keyboard, in any form: it asks which input has the focus and
 * scrolls only if it is out of sight. `scrollProps` go on the scroll, `content` on the view inside it.
 */
export function useFocusedField() {
  const scroll = useRef<ScrollView>(null);
  const content = useRef<View>(null);
  const offset = useRef(0);
  const viewport = useRef(0);

  const reveal = useCallback(() => {
    requestAnimationFrame(() => {
      const input = TextInput.State.currentlyFocusedInput();
      if (!input || !content.current) return;
      input.measureLayout(content.current, (_left, top, _width, height) => {
        const y = scrollToShow({ top, height, offset: offset.current, viewport: viewport.current, room: ROOM });
        if (y !== null) scroll.current?.scrollTo({ y, animated: true });
      });
    });
  }, []);

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', reveal);
    return () => shown.remove();
  }, [reveal]);

  const tellFocus = useCallback(() => {
    if (Keyboard.isVisible()) reveal();
  }, [reveal]);

  const scrollProps = useMemo(
    () => ({
      ref: scroll,
      scrollEventThrottle: 16,
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void (offset.current = event.nativeEvent.contentOffset.y),
      onLayout: (event: LayoutChangeEvent) => {
        const { height } = event.nativeEvent.layout;
        const shrank = height < viewport.current;
        viewport.current = height;
        // The keyboard takes its room after it says it is up.
        if (shrank && Keyboard.isVisible()) reveal();
      },
    }),
    [reveal]
  );
  return { scroll, content, scrollProps, tellFocus };
}
