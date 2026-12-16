import { useRef, type MouseEvent, type TouchEvent } from 'react';
import { HOLD_MS } from '../pwa/touchHold';

/** A finger is never still: past this it is a scroll. */
const MOVE_TOLERANCE_PX = 10;

/** Holding a finger on something, as a long press in the app; the click that follows the hold is swallowed. */
export function useHold(onHold: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const start = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const cancel = () => clearTimeout(timer.current);
  return {
    onTouchStart: (event: TouchEvent) => {
      const finger = event.touches[0];
      start.current = { x: finger?.clientX ?? 0, y: finger?.clientY ?? 0 };
      held.current = false;
      cancel();
      timer.current = setTimeout(() => {
        held.current = true;
        onHold();
      }, HOLD_MS);
    },
    onTouchMove: (event: TouchEvent) => {
      const finger = event.touches[0];
      if (finger && Math.hypot(finger.clientX - start.current.x, finger.clientY - start.current.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onTouchEnd: cancel,
    onTouchCancel: cancel,
    onClickCapture: (event: MouseEvent) => {
      if (!held.current) return;
      held.current = false;
      event.stopPropagation();
      event.preventDefault();
    },
  };
}
