import { useRef } from 'react';
import { Keyboard, type LayoutChangeEvent, type ScrollView } from 'react-native';

/** Room above the field the scroll goes to, so its title shows too. */
const ROOM_ABOVE = 12;
/** The keyboard going away resizes the scroll: it moves once that is done. */
const KEYBOARD_LEAVES_MS = 250;

/**
 * After a refusal, the form goes to the part with the problem. `block` goes on
 * its wrapper, a direct child of the `FormPage` that has `scroll`.
 */
export function useGoToField<Name extends string>() {
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Partial<Record<Name, number>>>({});
  const block = (name: Name) => ({ onLayout: (event: LayoutChangeEvent) => void (tops.current[name] = event.nativeEvent.layout.y) });
  const go = (name: Name) => {
    Keyboard.dismiss();
    const top = tops.current[name];
    if (top !== undefined) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, top - ROOM_ABOVE), animated: true }), KEYBOARD_LEAVES_MS);
  };
  return { scroll, block, go };
}
