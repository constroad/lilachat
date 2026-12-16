import { useEffect, useRef } from 'react';

/** What opens over a page of the shell closes with Escape alone: the page under it, which listens too, stays. */
export function useTopEscape(onClose: () => void): void {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    // On the window's capture, before the page's own listener.
    const onKey = (event: KeyboardEvent) => {
      // The app's own question is over everything: it answers first.
      if (event.key !== 'Escape' || document.querySelector('[role="alertdialog"]')) return;
      event.stopPropagation();
      latest.current();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
