import { DRIVE_SAVE_FAILED, driveCopyOf, type DriveCopy, type DrivePlace, type DriveSaveMemory, type DriveSaveRequest } from '@lilachat/shared';
import { api } from '../../api';

/**
 * «Guardar en el Drive» on the web (José 22/12): `msg.driveCopy` (the server's) and the copies the page writes itself
 * reach the local base and the open bubble through here. Without signal the request waits in this browser and goes
 * when the network comes back; a refusal puts the files back where they were and says why.
 */
export type DriveCopyChange = { chatId: string; seq: number; driveCopy: DriveCopy | null };
type Pending = { spaceId: string; clientId: string; chatId: string; request: DriveSaveRequest; previous: Record<string, DriveCopy | null> };

const listeners = new Set<(change: DriveCopyChange) => void>();
const refusals = new Set<(message: string) => void>();
const QUEUE_KEY = 'obrix.driveSave.queue';
const memoryKey = (clientId: string) => `obrix.driveSave.memory.${clientId}`;

export function receiveDriveCopy(raw: { chatId?: unknown; seq?: unknown; driveCopy?: unknown }): void {
  if (typeof raw.chatId !== 'string' || typeof raw.seq !== 'number') return;
  const change: DriveCopyChange = { chatId: raw.chatId, seq: raw.seq, driveCopy: raw.driveCopy === null ? null : driveCopyOf(raw.driveCopy) };
  listeners.forEach((listener) => listener(change));
}

export function subscribeDriveCopy(listener: (change: DriveCopyChange) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The open conversation says a refusal in its notice. */
export function subscribeDriveRefusal(listener: (message: string) => void): () => void {
  refusals.add(listener);
  return () => void refusals.delete(listener);
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or blocked storage only loses the convenience.
  }
}

const readQueue = (): Pending[] => readJson<Pending[]>(QUEUE_KEY, []);

/** `true`: done or refused for good (said); `false`: it never reached the server and waits. */
async function sendOne(pending: Pending, jwt: string): Promise<boolean> {
  const { spaceId, clientId, chatId, request, previous } = pending;
  const reply = await api<{ copies?: { seq: number; driveCopy: unknown }[] }>(`/workspaces/${spaceId}/clients/${clientId}/drive-saves`, { method: 'POST', body: request, jwt });
  if (reply.ok) {
    (reply.data.copies ?? []).forEach((one) => receiveDriveCopy({ chatId, seq: one.seq, driveCopy: one.driveCopy }));
    return true;
  }
  if (!reply.status || reply.status >= 500 || reply.status === 429) return false;
  request.seqs.forEach((seq) => receiveDriveCopy({ chatId, seq, driveCopy: previous[String(seq)] ?? null }));
  refusals.forEach((listener) => listener(reply.message ?? DRIVE_SAVE_FAILED));
  return true;
}

let draining = false;

/** Sends what waits, oldest first; stops at the first that does not reach the server. */
export async function drainDriveSaves(jwt: string): Promise<void> {
  if (draining || !jwt) return;
  draining = true;
  try {
    for (const pending of readQueue()) {
      if (!(await sendOne(pending, jwt))) return;
      writeJson(QUEUE_KEY, readQueue().filter((one) => one.request.key !== pending.request.key));
    }
  } finally {
    draining = false;
  }
}

/** Paints the bubbles at once, keeps the request and sends it now if it can. */
export function queueDriveSave(input: Pending & { jwt: string; me: string }): void {
  const { jwt, me, ...pending } = input;
  const online = typeof navigator === 'undefined' || navigator.onLine;
  const at = new Date().toISOString();
  pending.request.seqs.forEach((seq, index) => {
    const before = pending.previous[String(seq)];
    const mediaId = before?.status === 'done' ? before.mediaId : undefined;
    receiveDriveCopy({ chatId: pending.chatId, seq, driveCopy: { serviceId: pending.request.serviceId, folder: pending.request.folder, name: pending.request.names[index] ?? '', status: online ? 'saving' : 'queued', by: me, at, ...(mediaId ? { mediaId } : {}) } });
  });
  writeJson(QUEUE_KEY, [...readQueue(), pending]);
  void drainDriveSaves(jwt);
}

export const readDriveMemory = (clientId: string): DriveSaveMemory | null => readJson<DriveSaveMemory | null>(memoryKey(clientId), null);

export function rememberDrivePlace(clientId: string, place: DrivePlace): void {
  const memory = readDriveMemory(clientId);
  writeJson(memoryKey(clientId), { serviceId: place.serviceId, folders: { ...(memory?.folders ?? {}), [place.serviceId]: place.folder } } satisfies DriveSaveMemory);
}
