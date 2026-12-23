import { useCallback, useEffect, useRef, useState } from 'react';
import { sendStageList, sendStageWrite, withLandedEnds, workStagesOf, workStagesRequest, type SiteStageList, type StageFix, type WorkStageWrite } from '@lilachat/shared';
import { mapEditSender } from '../workMap/workProgressSender';
import type { ServiceAskTarget } from '../useServiceAsk';

export type StageWhere = { target: ServiceAskTarget; chatId: string; serviceId: string };
export type SiteStagesWeb = { list: SiteStageList | null; failed: boolean; busy: boolean; reload: () => void; write: (request: WorkStageWrite) => Promise<string | null> };

/**
 * The service's stages on the web: Portal's list, and each write sent at once through the same door as the
 * map (the web has no field queue); the list is asked again after a write Portal kept. `write` answers
 * null when it was kept, else Portal's reason.
 */
export function useSiteStagesWeb(where: StageWhere): SiteStagesWeb {
  const [list, setList] = useState<SiteStageList | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Ends Portal kept that its list does not carry yet (`withLandedEnds`). */
  const [landed, setLanded] = useState<WorkStageWrite[]>([]);
  const alive = useRef(true);
  const send = useCallback(() => mapEditSender(where.target, where.chatId, where.serviceId), [where.target, where.chatId, where.serviceId]);
  const reload = useCallback(() => {
    void send()(workStagesRequest(), sendStageList).then((answer) => {
      if (!alive.current) return;
      // An answer without data is agentes not handing Portal's list over: never read as «no stages».
      const read = answer.ok && answer.data !== undefined;
      if (read) setList(workStagesOf(answer.data));
      setFailed(!read);
    }, () => alive.current && setFailed(true));
  }, [send]);
  useEffect(() => {
    alive.current = true;
    reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  const write = useCallback(async (request: WorkStageWrite) => {
    setBusy(true);
    const answer = await send()(request, sendStageWrite).catch(() => null);
    if (alive.current) setBusy(false);
    if (!answer?.ok) return answer?.message ?? 'No se pudo guardar. Revisa tu señal y vuelve a intentarlo.';
    if (request.kind === 'work_stage_ends') setLanded((previous) => [...previous, request]);
    reload();
    return null;
  }, [send, reload]);
  return { list: list && withLandedEnds(list, landed), failed, busy, reload, write };
}

/** The browser's position while the stage is open, with its margin; `denied` when the person said no. */
export function useBrowserFix(): { fix: StageFix | null; denied: boolean } {
  const [state, setState] = useState<{ fix: StageFix | null; denied: boolean }>({ fix: null, denied: false });
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (position) => setState({ fix: { lat: position.coords.latitude, lng: position.coords.longitude, accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null }, denied: false }),
      (error) => setState((previous) => ({ fix: previous.fix, denied: error.code === error.PERMISSION_DENIED })),
      { enableHighAccuracy: true, maximumAge: 0 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return state;
}
