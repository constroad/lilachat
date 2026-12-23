import AsyncStorage from '@react-native-async-storage/async-storage';
import { ToastAndroid } from 'react-native';
import { DRIVE_SAVE_ACTION, DRIVE_SAVE_FAILED, driveCopyOf, newFieldJob, pendingDriveCopies, type DriveCopy, type DrivePlace, type DriveSaveMemory, type DriveSaveRequest, type FieldJob, type FieldJobScope, type FieldJobVerdict } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall } from '../../api/jsonCall';
import { enqueueFieldWork, registerFieldHandler } from '../../spaces/clients/fieldQueueStore';
import { saveEditedMessage } from '../mensajesGuardados';

/**
 * «Guardar en el Drive» on the phone (José 22/12): the request goes by the field queue, so without signal it waits
 * and goes by itself. The bubble shows where at once («En cola» without signal); the server's `msg.driveCopy`
 * corrects it. A refusal (Portal would not move it) puts the files back where they were and says why.
 */

/** What the job carries: the request and where each file was before, to put it back on a refusal. */
export type DriveSavePayload = { request: DriveSaveRequest; previous: Record<string, DriveCopy | null>; by?: string };
type CopyListener = (chatId: string, seq: number, copy: DriveCopy | null) => void;

const listeners = new Set<CopyListener>();

/** The open chat hears the copies the phone writes (the queue's, a refusal's), as it hears the server's. */
export function onLocalDriveCopy(listener: CopyListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function putLocalCopy(chatId: string, seq: number, copy: DriveCopy | null): void {
  void saveEditedMessage(chatId, seq, { driveCopy: copy });
  listeners.forEach((listener) => listener(chatId, seq, copy));
}

const say = (text: string) => ToastAndroid.show(text, ToastAndroid.LONG);

async function sendDriveSave(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const { request, previous, by } = job.payload as DriveSavePayload;
  const { spaceId, clientId, chatId } = job.scope;
  // «Guardando» now that it goes: what waited «en cola» says so before the server's «done» (it may come first).
  pendingDriveCopies({ request, previous, by: by ?? '', status: 'saving', at: new Date().toISOString() }).forEach(({ seq, copy }) => putLocalCopy(chatId, seq, copy));
  const reply = await jsonCall<{ copies?: { seq: number; driveCopy: unknown }[] }>(`${BASE_URL}/api/workspaces/${spaceId}/clients/${clientId}/drive-saves`, jwt, { method: 'POST', body: JSON.stringify(request) });
  if (reply.ok) {
    // Only what is final: a «saving» here can land after the socket already said «done» (E2E 22/12).
    (reply.data.copies ?? []).forEach((one) => {
      const copy = driveCopyOf(one.driveCopy);
      if (copy?.status === 'done') putLocalCopy(chatId, one.seq, copy);
    });
    return { outcome: 'done' };
  }
  if (!reply.status) return { outcome: 'retry', reached: false };
  if (reply.status >= 500 || reply.status === 429) return { outcome: 'retry', reached: true };
  // Refused for good: back where they were, said once; nothing left waiting in the queue.
  request.seqs.forEach((seq) => putLocalCopy(chatId, seq, previous[String(seq)] ?? null));
  say(reply.message ?? DRIVE_SAVE_FAILED);
  return { outcome: 'done' };
}
registerFieldHandler('drive_save', sendDriveSave);

/** Paints the bubbles at once and queues the request; `online` says «guardando» rather than «en cola». */
export async function queueDriveSave(input: { scope: FieldJobScope; request: DriveSaveRequest; previous: DriveSavePayload['previous']; me: string; online: boolean }): Promise<void> {
  const { scope, request, previous, me, online } = input;
  pendingDriveCopies({ request, previous, by: me, status: online ? 'saving' : 'queued', at: new Date().toISOString() }).forEach(({ seq, copy }) => putLocalCopy(scope.chatId, seq, copy));
  await enqueueFieldWork(newFieldJob({ key: request.key ?? `drive-save-${scope.chatId}-${Date.now()}`, kind: 'drive_save', scope, label: DRIVE_SAVE_ACTION, payload: { request, previous, by: me }, files: [], now: Date.now() }));
}

const memoryKey = (clientId: string) => `obrix:drive-save:${clientId}`;

/** The last service used in this client's channel and the last folder in each. */
export async function readDriveMemory(clientId: string): Promise<DriveSaveMemory | null> {
  const raw = await AsyncStorage.getItem(memoryKey(clientId)).catch(() => null);
  try {
    const parsed = raw ? (JSON.parse(raw) as DriveSaveMemory) : null;
    return parsed && typeof parsed.serviceId === 'string' && parsed.folders && typeof parsed.folders === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function rememberDrivePlace(clientId: string, place: DrivePlace): Promise<void> {
  const memory = await readDriveMemory(clientId);
  const next: DriveSaveMemory = { serviceId: place.serviceId, folders: { ...(memory?.folders ?? {}), [place.serviceId]: place.folder } };
  await AsyncStorage.setItem(memoryKey(clientId), JSON.stringify(next)).catch(() => undefined);
}
