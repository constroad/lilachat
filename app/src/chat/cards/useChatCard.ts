import { useCallback, useEffect, useReducer, useState } from 'react';
import type { CardType } from '@lilachat/shared';
import { agendaGet } from '../../agenda/agendaApi';
import { useTarjetaViva } from '../useTarjetaViva';

/** The last seen of each card, by `type:id`: the cell is recycled while scrolling and would come back blank. `null` = gone. */
const seen = new Map<string, unknown>();

/**
 * A live card of the chat (a poll, an event, a reminder, a checklist), as `useTarjeta` on the web: asked
 * every time it mounts, again when the server says it changed, and a 404 is «gone», not «try again».
 * `value` is `undefined` until the first answer.
 */
export function useChatCard<T>(params: { type: CardType; id: string; route: string; field: string; jwt: string }) {
  const { type, id, route, field, jwt } = params;
  const key = `${type}:${id}`;
  const [, redraw] = useReducer((times: number) => times + 1, 0);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  const put = useCallback(
    (next: T | null) => {
      seen.set(key, next);
      redraw();
    },
    [key]
  );
  const load = useCallback(async () => {
    const response = await agendaGet<Record<string, T>>(route, jwt);
    const value = response.ok ? response.data[field] : undefined;
    if (value !== undefined) {
      setFailedKey(null);
      put(value);
    } else if (!response.ok && response.status === 404) put(null);
    else setFailedKey(key);
  }, [key, route, field, jwt, put]);

  useEffect(() => {
    void load();
  }, [load]);
  useTarjetaViva(type, id, load);

  return { value: seen.get(key) as T | null | undefined, failed: failedKey === key, load, put };
}
