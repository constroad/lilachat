import { useEffect, useRef } from 'react';
import { Keyboard, type LayoutChangeEvent, type ScrollView } from 'react-native';

/** Room above the field the scroll goes to, so its title shows too. */
const ROOM_ABOVE = 12;
/** The keyboard going away resizes the scroll: it moves once that is done. */
const KEYBOARD_LEAVES_MS = 250;

/**
 * The field being written stays above the keyboard: the scroll goes to it once
 * the keyboard is up and the screen has its new height. `block` goes on the
 * field's wrapper, a direct child of the scroll; `focus`, on its input.
 */
export function useRevealFocused() {
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<Record<string, number>>({});
  const focused = useRef<string | null>(null);
  const reveal = useRef(() => {
    const top = focused.current === null ? undefined : tops.current[focused.current];
    if (top !== undefined) requestAnimationFrame(() => scroll.current?.scrollTo({ y: Math.max(0, top - ROOM_ABOVE), animated: true }));
  }).current;
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', reveal);
    return () => shown.remove();
  }, [reveal]);
  const block = (name: string) => ({ onLayout: (event: LayoutChangeEvent) => void (tops.current[name] = event.nativeEvent.layout.y) });
  const focus = (name: string) => () => {
    focused.current = name;
    // From one field to the next the keyboard does not move, so nothing else would tell.
    if (Keyboard.isVisible()) reveal();
  };
  /** After a refusal: to the field with the problem, with the keyboard out of the way. */
  const go = (name: string) => {
    focused.current = null;
    Keyboard.dismiss();
    const top = tops.current[name];
    if (top !== undefined) setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, top - ROOM_ABOVE), animated: true }), KEYBOARD_LEAVES_MS);
  };
  return { scroll, block, focus, go };
}
