import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sendStageList, stageWritesOf, withLandedEnds, withQueuedStageWrites, workStagesOf, workStagesRequest, type FieldJob, type SiteStageList, type WorkStageWrite } from '@lilachat/shared';
import { fieldQueueNow, onFieldJobDone, subscribeFieldQueue } from '../fieldQueueStore';
import { mapEditSender } from '../workMap/workProgressSender';
import { spaceDiskKey } from '../../spaceCache';
import type { ServiceScope } from '../serviceScope';

export type SiteStagesState = { list: SiteStageList | null; /** The last ask failed: what is on screen is the kept copy, if any. */ failed: boolean; loading: boolean };

const copyKey = (scope: ServiceScope) => spaceDiskKey(`${scope.target.spaceId}:site-stages:${scope.serviceId}`);
const landedKey = (scope: ServiceScope) => spaceDiskKey(`${scope.target.spaceId}:site-stages-landed:${scope.serviceId}`);
const LANDED_MAX = 20;

/** The ends this phone got into Portal, kept until Portal's list carries them (`withLandedEnds`). */
async function readLanded(scope: ServiceScope): Promise<WorkStageWrite[]> {
  const raw = await AsyncStorage.getItem(landedKey(scope)).catch(() => null);
  try {
    return raw ? stageWritesOf((JSON.parse(raw) as unknown[]).map((request) => ({ request }))) : [];
  } catch {
    return [];
  }
}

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
  const [landed, setLanded] = useState<WorkStageWrite[]>([]);
  const alive = useRef(true);
  const load = useCallback(async () => {
    setState((previous) => ({ ...previous, loading: true }));
    const answer = await mapEditSender(scope.target, scope.chatId, scope.serviceId)(workStagesRequest(), sendStageList).catch(() => null);
    if (!alive.current) return;
    // An answer without data is agentes not handing Portal's list over: never read as «no stages».
    if (answer?.ok && answer.data !== undefined) {
      AsyncStorage.setItem(copyKey(scope), JSON.stringify(answer.data)).catch(() => undefined);
      return setState({ list: workStagesOf(answer.data), failed: false, loading: false });
    }
    console.warn('site-stages: list unavailable', answer?.message ?? 'no answer');
    const kept = await keptCopy(scope);
    if (alive.current) setState((previous) => ({ list: previous.list ?? kept, failed: true, loading: false }));
  }, [scope]);
  useEffect(() => {
    alive.current = true;
    void load();
    void readLanded(scope).then((kept) => alive.current && setLanded(kept));
    const off = onFieldJobDone((job: FieldJob) => {
      if (job.kind !== 'stage_write' || job.scope.serviceId !== scope.serviceId) return;
      const [write] = stageWritesOf([job.payload]);
      if (write?.kind === 'work_stage_ends') {
        setLanded((previous) => {
          const next = [...previous, write].slice(-LANDED_MAX);
          AsyncStorage.setItem(landedKey(scope), JSON.stringify(next)).catch(() => undefined);
          return next;
        });
      }
      void load();
    });
    return () => {
      alive.current = false;
      off();
    };
  }, [load, scope]);
  const jobs = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  const waiting = useMemo(() => stageWritesOf(jobs.filter((job) => job.kind === 'stage_write' && job.scope.serviceId === scope.serviceId).map((job) => job.payload)), [jobs, scope.serviceId]);
  const list = useMemo(() => (state.list || waiting.length ? withQueuedStageWrites(withLandedEnds(state.list ?? { stages: [] }, landed), waiting) : null), [state.list, landed, waiting]);
  return { list, failed: state.failed, loading: state.loading, reload: load };
}
