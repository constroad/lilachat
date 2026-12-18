import { useCallback, useRef, useSyncExternalStore, type MouseEvent, type PointerEvent } from 'react';

/**
 * Holding a message on a touch screen opens its menu with the quick reactions, as the APK does (José 17/12: on the
 * PWA holding a message did nothing; the menu only came with the mouse's hover). One message at a time.
 */
export const LONG_PRESS_MS = 450;
/** A finger that moves this far is scrolling, not holding. */
const MOVE_TOLERANCE_PX = 10;

let pressed: string | null = null;
const listeners = new Set<() => void>();
const announce = () => listeners.forEach((listener) => listener());

export function pressMessage(clientKey: string | null): void {
  if (pressed === clientKey) return;
  pressed = clientKey;
  announce();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Whether this message was just held: its menu opens. */
export function useHeld(clientKey: string): boolean {
  return useSyncExternalStore(subscribe, () => pressed === clientKey, () => false);
}

type Press = { timer: ReturnType<typeof setTimeout>; x: number; y: number };

/**
 * The row's handlers. Only a finger or a pen holds (the mouse keeps its hover and right click). After a hold, the
 * finger's lifting does not also tap what was under it (a photo would open), and the phone's own menu and text
 * selection do not show.
 */
export function useLongPressMessage(clientKey: string, enabled: boolean) {
  const press = useRef<Press | null>(null);
  const firedAt = useRef(0);
  const cancel = useCallback(() => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }, []);
  const onPointerDown = useCallback(
    (event: PointerEvent) => {
      if (!enabled || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
      cancel();
      const timer = setTimeout(() => {
        press.current = null;
        firedAt.current = Date.now();
        navigator.vibrate?.(15);
        pressMessage(clientKey);
      }, LONG_PRESS_MS);
      press.current = { timer, x: event.clientX, y: event.clientY };
    },
    [enabled, clientKey, cancel]
  );
  const onPointerMove = useCallback(
    (event: PointerEvent) => {
      const start = press.current;
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE_PX) cancel();
    },
    [cancel]
  );
  const justHeld = () => Date.now() - firedAt.current < 800;
  const onClickCapture = useCallback((event: MouseEvent) => {
    // The menu that opened lives in a portal: its taps reach here through React, and they go on.
    if (!justHeld() || !(event.currentTarget as Node).contains(event.target as Node)) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);
  const onContextMenu = useCallback(
    (event: MouseEvent) => {
      // The phone's own menu on a held message; the mouse's right click stays the browser's.
      if (press.current || justHeld()) event.preventDefault();
    },
    []
  );
  return { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onClickCapture, onContextMenu };
}
