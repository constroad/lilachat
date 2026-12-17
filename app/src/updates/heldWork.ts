import { useEffect } from 'react';
import { openOverlays } from '../ui/overlays';

/**
 * What a reload would drop (José 17/12): photos waiting in the field and a voice note being recorded,
 * which no sheet holds, and anything open over the app, since it may be a form half filled.
 */
let held = 0;

export function holdWork(): () => void {
  held += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held -= 1;
  };
}

export function useHeldWork(holding: boolean): void {
  useEffect(() => {
    if (!holding) return;
    const letGo = holdWork();
    return () => letGo();
  }, [holding]);
}

export const workAtRisk = (): number => held + openOverlays();
