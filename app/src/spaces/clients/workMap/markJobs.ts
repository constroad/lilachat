import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { fieldMarkLabel, fieldMarkWritesOf, newFieldJob, sendFieldMark, watchFieldRun, withQueuedMarks, type FieldJob, type FieldJobVerdict, type WorkMapMark, type WorkMarkWrite } from '@lilachat/shared';
import { enqueueFieldWork, fieldQueueNow, onFieldJobDone, registerFieldHandler, subscribeFieldQueue } from '../fieldQueueStore';
import { watchedDoor } from '../watchedDoor';
import type { ServiceScope } from '../serviceScope';

/**
 * A mark dropped on the plan from the walk (José 30/12) always leaves by the field queue, with signal or without
 * it: the site has none more often than not. The phone's entry key IS the mark's id at Portal, so a resend lands
 * the same mark; moving or taking one off lands the same when sent twice.
 */
type MarkPayload = { request: WorkMarkWrite };

async function sendMark(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const { request } = job.payload as unknown as MarkPayload;
  const watch = watchFieldRun();
  const sent = await sendFieldMark(watchedDoor(job, jwt, watch, request));
  return sent.ok ? { outcome: 'done' } : watch.verdictOf(sent);
}
registerFieldHandler('map_mark', sendMark);

export async function enqueueMarkWrite(scope: ServiceScope, request: WorkMarkWrite, key: string): Promise<void> {
  const jobScope = { spaceId: scope.target.spaceId, clientId: scope.target.clientId, serviceId: scope.serviceId, chatId: scope.chatId };
  const payload: MarkPayload = { request };
  await enqueueFieldWork(newFieldJob({ key, kind: 'map_mark', scope: jobScope, label: fieldMarkLabel(request), payload: payload as unknown as Record<string, unknown>, files: [], now: Date.now() }));
}

/** The plan's marks with what waits on the phone on top; a mark that lands asks for the map again. */
export function useQueuedMarks(serviceId: string, marks: readonly WorkMapMark[], reload?: () => void): { marks: WorkMapMark[]; waiting: number } {
  const jobs = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  const writes = useMemo(() => fieldMarkWritesOf(jobs.filter((job) => job.kind === 'map_mark' && job.scope.serviceId === serviceId).map((job) => job.payload)), [jobs, serviceId]);
  useEffect(() => {
    const stop = onFieldJobDone((job) => {
      if (job.kind === 'map_mark' && job.scope.serviceId === serviceId) reload?.();
    });
    return stop;
  }, [serviceId, reload]);
  const drawn = useMemo(() => (writes.length ? withQueuedMarks(marks, writes) : [...marks]), [marks, writes]);
  return { marks: drawn, waiting: writes.length };
}
