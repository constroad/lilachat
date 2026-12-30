import { useCallback, useEffect, useRef, useState } from 'react';
import { afterQuietReload, reloadWorkMap, loadWorkMap, type ChannelLinks, type WorkMap, type WorkMapState } from '@lilachat/shared';
import { api } from '../../../api';
import { keepWorkMap, keptWorkMap } from './keptWorkMap';

type ServiceTarget = { kind: 'service'; clientId: string; serviceId: string };

/** The map of a service; only the latest question answers. */
export function useWorkMap(jwt: string, links: ChannelLinks, target: ServiceTarget) {
  const [state, setState] = useState<WorkMapState>({ kind: 'loading' });
  const shown = useRef(state);
  shown.current = state;
  const latestLinks = useRef(links);
  latestLinks.current = links;
  const turn = useRef(0);
  const { clientId, serviceId } = target;
  /** `quiet` after an edit: the map on screen stays while Portal answers (an open street does not close). */
  const load = useCallback(async (quiet = false) => {
    turn.current += 1;
    const asked = turn.current;
    // The kept copy first, refreshed behind (lilachat 30/12): a new Portal link takes up to 7 s, and without signal
    // the PWA waited for that failure before showing anything.
    const kept = quiet ? null : await keptWorkMap(clientId, serviceId).catch(() => null);
    if (!quiet && asked === turn.current) setState(kept ?? { kind: 'loading' });
    const read = (link: string) => api<{ map: WorkMap | null }>('/service-work-map', { jwt, body: { link, serviceId } });
    const link = () => latestLinks.current.map({ kind: 'service', clientId, serviceId });
    // After an edit the link on screen is read again: a new one is a new public link in Portal.
    const fresh = quiet ? await reloadWorkMap(shown.current, link, read) : await loadWorkMap(link, read);
    // Without signal the kept copy is shown, with no link to Portal (José 30/12, like the APK).
    if (fresh.kind === 'ready') void keepWorkMap(clientId, serviceId, fresh.map).catch(() => undefined);
    const next = fresh.kind === 'failed' ? kept ?? (await keptWorkMap(clientId, serviceId).catch(() => null)) ?? fresh : fresh;
    if (asked === turn.current) setState((previous) => (quiet || kept ? afterQuietReload(previous, next) : next));
  }, [jwt, clientId, serviceId]);
  useEffect(() => {
    void load();
    return () => {
      turn.current += 1;
    };
  }, [load]);
  return { state, retry: load, refresh: () => load(true) };
}
