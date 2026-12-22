import { useEffect, useState } from 'react';
import { isUnreachable, readServiceAsk, serviceAskPath, type ServiceAskBody, type ServiceAskKind, type ServiceAskResult, type ServiceAskValue } from '@lilachat/shared';
import { api } from '../../api';

const OFFLINE_LINE = 'Sin señal. Lo guardado en este teléfono se abre igual.';

export type ServiceAskTarget = { jwt: string; spaceId: string; clientId: string };

/**
 * Asked when it opens, never stored (pending 121; José 30/10): agentes asks Portal in the same request. `null` while it loads.
 * A new `round` asks again keeping what is on screen (after a payment, agentes 31/10).
 */
export function useServiceAsk<K extends ServiceAskKind>(kind: K, target: ServiceAskTarget, serviceId: string | null, round = 0): ServiceAskResult<ServiceAskValue<K>> | null {
  const { jwt, spaceId, clientId } = target;
  const [answer, setAnswer] = useState<ServiceAskResult<ServiceAskValue<K>> | null>(null);
  useEffect(() => {
    if (round === 0) setAnswer(null);
    if (!serviceId) return undefined;
    // No token yet (the PWA opened cold without signal): the same as no signal, never «Sin sesión» (Portal E2E 22/12).
    if (!jwt) {
      setAnswer({ ...readServiceAsk(kind, { message: OFFLINE_LINE }), offline: true } as ServiceAskResult<ServiceAskValue<K>>);
      return undefined;
    }
    const controller = new AbortController();
    void api<ServiceAskBody>(serviceAskPath(spaceId, clientId, serviceId, kind), { jwt, signal: controller.signal }).then((response) => {
      if (controller.signal.aborted) return;
      const read = readServiceAsk(kind, response.ok ? response.data : { message: response.message });
      setAnswer(!response.ok && !read.ok && isUnreachable(response) ? { ...read, offline: true } : read);
    });
    return () => controller.abort();
  }, [kind, jwt, spaceId, clientId, serviceId, round]);
  return answer;
}
