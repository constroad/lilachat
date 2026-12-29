import { useEffect, useState, type RefObject } from 'react';
import { cadThumbStateOf, PLAN_GENERATING_TRIES, untilPdfReady, type CadThumbState } from '@lilachat/shared';

/**
 * The card's picture of a plan (José 29/12, prototype `cad-card`): asked when the card comes into view, waiting the
 * server's 202 while it draws it. Never a broken image: whatever goes wrong ends in the clean tile.
 */
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const NETWORK_FAILED = 0;

async function fetchThumb(path: string, jwt: string): Promise<CadThumbState> {
  let last: Response | null = null;
  const readiness = await untilPdfReady(async () => {
    last = await fetch(path, { headers: { Authorization: `Bearer ${jwt}` } }).catch(() => null);
    return { status: last?.status ?? NETWORK_FAILED, retryAfter: last?.headers.get('Retry-After') };
  }, pause, PLAN_GENERATING_TRIES);
  const response = last as Response | null;
  const body: unknown = readiness === 'ready' && response ? await response.json().catch(() => null) : null;
  return cadThumbStateOf({ readiness, body });
}

/** Whether the card was ever on screen (a chat with many plans only draws the ones that are seen). */
function useSeen(card: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const element = card.current;
    if (seen || !element) return;
    if (typeof IntersectionObserver === 'undefined') return void setSeen(true);
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setSeen(true));
    observer.observe(element);
    return () => observer.disconnect();
  }, [card, seen]);
  return seen;
}

export function useCadThumbWeb(path: string | null, jwt: string, card: RefObject<Element | null>): CadThumbState {
  const seen = useSeen(card);
  const [thumb, setThumb] = useState<CadThumbState>({ state: 'loading' });
  useEffect(() => {
    if (!path) return void setThumb({ state: 'none', version: null });
    if (!seen) return;
    let alive = true;
    void fetchThumb(path, jwt).then((state) => alive && setThumb(state));
    return () => {
      alive = false;
    };
  }, [path, jwt, seen]);
  return thumb;
}
