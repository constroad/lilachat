import { newFieldJob, sendStageWrite, stageWriteLabel, watchFieldRun, type FieldJob, type FieldJobVerdict, type WorkStageWrite } from '@lilachat/shared';
import { enqueueFieldWork, registerFieldHandler } from '../fieldQueueStore';
import { watchedDoor } from '../watchedDoor';
import type { ServiceScope } from '../serviceScope';

/**
 * A stage's end or a partida's share (José 23/12) always leaves by the field queue, with signal or without it:
 * the site has none more often than not. Both writes land the same when sent twice (Portal replaces, never adds),
 * so the job's key is only the phone's own; the queue keeps the order they were made in.
 */
type StagePayload = { request: WorkStageWrite };

async function sendStage(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const { request } = job.payload as unknown as StagePayload;
  const watch = watchFieldRun();
  const sent = await sendStageWrite(watchedDoor(job, jwt, watch, request));
  return sent.ok ? { outcome: 'done' } : watch.verdictOf(sent);
}
registerFieldHandler('stage_write', sendStage);

export async function enqueueStageWrite(scope: ServiceScope, request: WorkStageWrite, stageName: string): Promise<void> {
  const jobScope = { spaceId: scope.target.spaceId, clientId: scope.target.clientId, serviceId: scope.serviceId, chatId: scope.chatId };
  const payload: StagePayload = { request };
  await enqueueFieldWork(newFieldJob({ key: request.entry_id, kind: 'stage_write', scope: jobScope, label: stageWriteLabel(request, stageName), payload: payload as unknown as Record<string, unknown>, files: [], now: Date.now() }));
}
