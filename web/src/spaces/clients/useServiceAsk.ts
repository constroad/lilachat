import { useEffect, useState } from 'react';
import { firstShownAnswer, isUnreachable, readServiceAsk, serviceAskPath, settleServiceAnswer, type ServiceAskBody, type ServiceAskKind, type ServiceAskResult, type ServiceAskValue, type ShownServiceAnswer } from '@lilachat/shared';
import { api } from '../../api';
import { dropKeptServiceAnswer, keepServiceAnswer, KEPT_SERVICE_KINDS, readKeptServiceAnswer } from './keptServiceAnswers';

const OFFLINE_LINE = 'Sin señal. Lo guardado en este teléfono se abre igual.';

export type ServiceAskTarget = { jwt: string; spaceId: string; clientId: string };

/** One ask to the server, read as the screen reads it; `offline` when it never reached the server. */
async function askService<K extends ServiceAskKind>(kind: K, target: ServiceAskTarget, serviceId: string, signal: AbortSignal): Promise<ServiceAskResult<ServiceAskValue<K>>> {
  // No token yet (the PWA opened cold without signal): the same as no signal, never «Sin sesión» (Portal E2E 22/12).
  if (!target.jwt) return { ...readServiceAsk(kind, { message: OFFLINE_LINE }), offline: true } as ServiceAskResult<ServiceAskValue<K>>;
  const response = await api<ServiceAskBody>(serviceAskPath(target.spaceId, target.clientId, serviceId, kind), { jwt: target.jwt, signal });
  const read = readServiceAsk(kind, response.ok ? response.data : { message: response.message });
  return !response.ok && !read.ok && isUnreachable(response) ? { ...read, offline: true } : read;
}

/** Each time the browser gets its connection back while the screen shows a kept copy, a new count asks again. */
function useBackOnline(offline: boolean): number {
  const [returns, setReturns] = useState(0);
  useEffect(() => {
    if (!offline) return undefined;
    const back = () => setReturns((count) => count + 1);
    window.addEventListener('online', back);
    return () => window.removeEventListener('online', back);
  }, [offline]);
  return returns;
}

/**
 * Asked when it opens; `null` while it loads. A new `round` asks again keeping what is on screen (after a payment, agentes 31/10).
 * Since 30/12 the detail and the Drive are kept in the person's base, as the APK keeps them since 26/11 (José: the PWA's
 * Drive did not open without a connection): the copy paints at once, the server confirms or corrects behind, and
 * without a connection the copy stays with `offline` until the browser is online again, which asks once more.
 */
export function useServiceAsk<K extends ServiceAskKind>(kind: K, target: ServiceAskTarget, serviceId: string | null, round = 0): ShownServiceAnswer<ServiceAskValue<K>> | null {
  const { jwt, spaceId, clientId } = target;
  const [answer, setAnswer] = useState<ShownServiceAnswer<ServiceAskValue<K>> | null>(null);
  const returns = useBackOnline(Boolean(answer && 'offline' in answer && answer.offline));
  // Another service (or space, client, kind): nothing of the previous one may stay on screen.
  useEffect(() => {
    setAnswer(null);
  }, [kind, spaceId, clientId, serviceId]);
  useEffect(() => {
    if (!serviceId) return undefined;
    const controller = new AbortController();
    const asked = { jwt, spaceId, clientId };
    const kept = KEPT_SERVICE_KINDS.has(kind);
    void (async () => {
      const saved = kept ? await readKeptServiceAnswer<ServiceAskValue<K>>(asked, kind, serviceId) : null;
      if (controller.signal.aborted) return;
      if (saved) setAnswer((current) => current ?? firstShownAnswer(saved));
      const fresh = await askService(kind, asked, serviceId, controller.signal);
      if (controller.signal.aborted) return;
      if (!kept) return setAnswer(fresh);
      const settled = settleServiceAnswer(fresh, saved, Date.now());
      setAnswer(settled.shown);
      if (settled.write) void keepServiceAnswer(asked, kind, serviceId, settled.write);
      if (settled.drop) void dropKeptServiceAnswer(asked, kind, serviceId);
    })();
    return () => controller.abort();
  }, [kind, jwt, spaceId, clientId, serviceId, round, returns]);
  return answer;
}
