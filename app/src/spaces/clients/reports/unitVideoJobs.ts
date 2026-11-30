import { useSyncExternalStore } from 'react';
import { attachUnitVideo, sendUnitVideoJob, unitVideoJobOf, unitVideosWaiting, watchFieldRun, type FieldJob, type FieldJobVerdict, type UnitVideoPayload } from '@lilachat/shared';
import { enqueueFieldWork, fieldQueueNow, keepFieldFile, registerFieldHandler, subscribeFieldQueue } from '../fieldQueueStore';
import { uploadKeptFile, type CapturedUnitVideo } from '../useDriveUpload';
import { watchedDoor } from '../watchedDoor';

/** Where the video belongs: the client's channel and its service. */
export type UnitVideoScope = { spaceId: string; clientId: string; serviceId: string; chatId: string };

/**
 * A unit's optional video on the phone (José 30/11): kept on disk and sent by the field queue, with
 * signal or without it. First to the service's Drive (`subir_al_drive`, its id kept so a retry never
 * uploads twice), then `agregar_video_adicional` ties it to the unit.
 */
async function sendUnitVideo(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const watch = watchFieldRun();
  return sendUnitVideoJob(job, {
    upload: (file, clientUploadId) => uploadKeptFile(file, job.scope, jwt, watch, clientUploadId),
    uploadVerdict: (result) => watch.verdictOf(result),
    attach: (request) => attachUnitVideo(watchedDoor(job, jwt, watch, request)),
  });
}
registerFieldHandler('unit_video', sendUnitVideo);

/** Copies the video out of the camera's cache and queues it; it leaves by itself. */
export async function enqueueUnitVideo(scope: UnitVideoScope, payload: Omit<UnitVideoPayload, 'at'>, captured: CapturedUnitVideo): Promise<void> {
  const { source, facts } = captured.file;
  const kept = await keepFieldFile({ uri: source.uri, name: source.name, mime: source.mime, ...(facts.sizeBytes ? { sizeBytes: facts.sizeBytes } : {}), ...(facts.seconds ? { seconds: facts.seconds } : {}), ...(source.stamp ? { stamp: source.stamp } : {}) });
  await enqueueFieldWork(unitVideoJobOf({ key: captured.file.key, scope, payload: { ...payload, at: captured.takenAt }, file: kept, now: Date.now() }));
}

/** The videos of each unit still waiting on the phone, live. */
export function useUnitVideosWaiting(): (unitId: string) => number {
  const jobs = useSyncExternalStore(subscribeFieldQueue, fieldQueueNow);
  return (unitId) => unitVideosWaiting(jobs, unitId);
}
