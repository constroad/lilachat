import { useEffect, useRef } from 'react';

/**
 * Android's Back closes what is open over the chat instead of leaving it, as in
 * the app: an entry of its own in the history, with the same address. Closed
 * any other way, that entry is taken back.
 */
export function useBackCloses(open: boolean, onClose: () => void): void {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const mark = { over: `${location.pathname}#${performance.now()}` };
    let pushed = false;
    // A moment later, so that an effect React runs twice does not leave an entry behind.
    const push = setTimeout(() => {
      pushed = true;
      history.pushState(mark, '', location.href);
    }, 0);
    let gone = false;
    const onPop = () => {
      gone = true;
      close.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      // Someone went somewhere else meanwhile (another chat): that entry is not ours to take.
      clearTimeout(push);
      if (pushed && !gone && (history.state as typeof mark | null)?.over === mark.over) history.back();
    };
  }, [open]);
}
