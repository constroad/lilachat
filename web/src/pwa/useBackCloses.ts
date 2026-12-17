import { useEffect, useRef } from 'react';
import { nextTurn, openLayer } from './backLayers';

/**
 * While `open`, the phone's Back does `onClose` instead of leaving the chat (`backLayers`). A screen with
 * steps inside (folders, the pages of a form) says how many Backs it takes to leave it, and `onClose` does one.
 */
export function useBackCloses(open: boolean | number, onClose: () => void): void {
  const steps = Number(open);
  const close = useRef(onClose);
  close.current = onClose;
  const turn = useRef(0);
  if (steps === 0) turn.current = 0;
  else turn.current ||= nextTurn();
  useEffect(() => {
    if (steps === 0) return;
    return openLayer(() => close.current(), steps, turn.current);
  }, [steps]);
}
