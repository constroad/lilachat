import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sendStageList, stageWritesOf, withQueuedStageWrites, workStagesOf, workStagesRequest, type SiteStageList } from '@lilachat/shared';
import { fieldQueueNow, onFieldJobDone, subscribeFieldQueue } from '../fieldQueueStore';
import { mapEditSender } from '../workMap/workProgressSender';
import { spaceDiskKey } from '../../spaceCache';
import type { ServiceScope } from '../serviceScope';

export type SiteStagesState = { list: SiteStageList | null; /** The last ask failed: what is on screen is the kept copy, if any. */ failed: boolean; loading: boolean };

const copyKey = (scope: ServiceScope) => spaceDiskKey(`${scope.target.spaceId}:site-stages:${scope.serviceId}`);

async function keptCopy(scope: ServiceScope): Promise<SiteStageList | null> {
  const raw = await AsyncStorage.getItem(copyKey(scope)).catch(() => null);
  try {
    return raw ? workStagesOf(JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

/**
 * The service's stages from Portal, the copy kept for a site without signal, and on top what waits in the
 * field queue (an end fixed or a share marked shows at once). A job of this service that lands asks again.
 */
export function useSiteStages(scope: ServiceScope) {
  const [state, setState] = useState<SiteStagesState>({ list: null, failed: false, loading: true });
  const alive = useRef(true);
  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, loading: true }));
    const answer = await mapEditSender(scope.target, scope.chatId, scope.serviceId)(workStagesRequest(), sendStageList).catch(() => null);
    if (!alive.current) return;
    if (answer?.ok) {
      AsyncStorage.setItem(copyKey(scope), JSON.stringify(answer.data ?? {})).catch(() => undefined);
      return setState({ list: workStagesOf(answer.data), failed: false, loading: false });
    }
    console.warn('site-stages: list unavailable', answer?.message ?? 'no answer');
    const kept = await keptCopy(scope);
    if (alive.current) setState((previous) => ({ list: previous.list ?? kept, failed: true, loading: false }));
  }, [scope]);
  useEffect(() => {
    alive.current = true;
    void load();
    const off = onFieldJobDone((job) => {
      if (job.kind === 'stage_write' && job.scope.serviceId === scope.serviceId) void load();
    });
    return () => {
      alive.current = false;
      off();
    };
  }, [load, scope.serviceId]);
  const jobs = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  const waiting = useMemo(() => stageWritesOf(jobs.filter((job) => job.kind === 'stage_write' && job.scope.serviceId === scope.serviceId).map((job) => job.payload)), [jobs, scope.serviceId]);
  const list = useMemo(() => (state.list || waiting.length ? withQueuedStageWrites(state.list ?? { stages: [] }, waiting) : null), [state.list, waiting]);
  return { list, failed: state.failed, loading: state.loading, reload: load };
}
