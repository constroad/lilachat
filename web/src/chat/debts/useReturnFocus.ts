import { useLayoutEffect, useState } from 'react';

/** Where the focus goes when whoever opened the dialog is gone (a menu that closed behind it). */
const FALLBACKS = '[data-testid="btn-registrar-pago"], [data-testid="btn-ver-movimientos"], [data-testid="btn-plegar-deuda"], [data-testid="btn-menu"]';

/**
 * A closed dialog gives the focus back to what opened it. The opener is read
 * while rendering: by the first effect an `autoFocus` field already took it.
 * A layout cleanup, so the next dialog's own focus comes after this one.
 */
export function useReturnFocus(): void {
  const [opener] = useState(() => (document.activeElement instanceof HTMLElement ? document.activeElement : null));
  useLayoutEffect(
    () => () => {
      const usable = opener?.isConnected && opener !== document.body && !opener.closest('[role="menu"]');
      (usable ? opener : document.querySelector<HTMLElement>(FALLBACKS))?.focus();
    },
    [opener]
  );
}

/** On a phone the focus opens the keyboard over the sheet: only a mouse or a trackpad starts on the field. */
export const startsOnField = (): boolean => window.matchMedia?.('(pointer: coarse)').matches !== true;
