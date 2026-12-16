import { useEffect, useRef } from 'react';

/** Coming back and reconnecting arrive together: they ask once. */
export const CATCH_UP_GAP_MS = 10_000;

/**
 * The spaces are read again when the page comes back to the front or its socket
 * reconnects (José 16/12): a phone cuts the socket of a page behind, and the
 * «workspaces.changed» of a request sent meanwhile was never heard.
 */
export function useSpacesCatchUp(connected: boolean, reload: () => void): void {
  const run = useRef(reload);
  run.current = reload;
  const last = useRef(0);
  const ask = useRef(() => {
    if (Date.now() - last.current < CATCH_UP_GAP_MS) return;
    last.current = Date.now();
    run.current();
  });
  const wasConnected = useRef(false);
  useEffect(() => {
    if (!connected) return;
    // The first connection comes with the first load of the list.
    if (wasConnected.current) ask.current();
    wasConnected.current = true;
  }, [connected]);
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && ask.current();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
