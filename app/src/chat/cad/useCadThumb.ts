import { useEffect, useState } from 'react';
import { cadThumbStateOf, PLAN_GENERATING_TRIES, untilPdfReady, type CadThumbState } from '@lilachat/shared';

/**
 * The card's picture of a plan in the APK (José 29/12, prototype `cad-card`): asked with the session, waiting the
 * server's 202 while it draws it. Whatever goes wrong ends in the clean tile, never a broken image.
 */
const NETWORK_FAILED = 0;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchThumb(url: string, jwt: string): Promise<CadThumbState> {
  let last: Response | null = null;
  const readiness = await untilPdfReady(async () => {
    last = await fetch(url, { headers: { Authorization: `Bearer ${jwt}` } }).catch(() => null);
    return { status: last?.status ?? NETWORK_FAILED, retryAfter: last?.headers.get('Retry-After') };
  }, pause, PLAN_GENERATING_TRIES);
  const response = last as Response | null;
  const body: unknown = readiness === 'ready' && response ? await response.json().catch(() => null) : null;
  return cadThumbStateOf({ readiness, body });
}

export function useCadThumb(url: string | null, jwt: string): CadThumbState {
  const [thumb, setThumb] = useState<CadThumbState>({ state: 'loading' });
  useEffect(() => {
    if (!url) return void setThumb({ state: 'none', version: null });
    let alive = true;
    void fetchThumb(url, jwt).then((state) => alive && setThumb(state), () => alive && setThumb({ state: 'none', version: null }));
    return () => {
      alive = false;
    };
  }, [url, jwt]);
  return thumb;
}
