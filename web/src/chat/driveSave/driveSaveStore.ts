import { DRIVE_SAVE_FAILED, driveCopyOf, pendingDriveCopies, type DriveCopy, type DrivePlace, type DriveSaveMemory, type DriveSaveRequest } from '@lilachat/shared';
import { api } from '../../api';

/**
 * «Guardar en el Drive» on the web (José 22/12): `msg.driveCopy` (the server's) and the copies the page writes itself
 * reach the local base and the open bubble through here. Without signal the request waits in this browser and goes
 * when the network comes back; a refusal puts the files back where they were and says why.
 */
export type DriveCopyChange = { chatId: string; seq: number; driveCopy: DriveCopy | null };
type Pending = { spaceId: string; clientId: string; chatId: string; request: DriveSaveRequest; previous: Record<string, DriveCopy | null>; by?: string };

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

/** A value kept in this browser, or `fallback` («Agregar al informe» keeps its queue and rows the same way). */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full or blocked storage only loses the convenience.
  }
}

const readQueue = (): Pending[] => readJson<Pending[]>(QUEUE_KEY, []);

/** `true`: done or refused for good (said); `false`: it never reached the server and waits. */
async function sendOne(pending: Pending, jwt: string): Promise<boolean> {
  const { spaceId, clientId, chatId, request, previous, by } = pending;
  // «Guardando» now that it goes: what waited «en cola» says so before the server's «done» (it may come first).
  pendingDriveCopies({ request, previous, by: by ?? '', status: 'saving', at: new Date().toISOString() }).forEach(({ seq, copy }) => receiveDriveCopy({ chatId, seq, driveCopy: copy }));
  const reply = await api<{ copies?: { seq: number; driveCopy: unknown }[] }>(`/workspaces/${spaceId}/clients/${clientId}/drive-saves`, { method: 'POST', body: request, jwt });
  if (reply.ok) {
    // Only what is final: a «saving» here can land after the socket already said «done» (E2E 22/12).
    (reply.data.copies ?? []).forEach((one) => (one.driveCopy as { status?: string } | null)?.status === 'done' && receiveDriveCopy({ chatId, seq: one.seq, driveCopy: one.driveCopy }));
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
  pendingDriveCopies({ request: pending.request, previous: pending.previous, by: me, status: online ? 'saving' : 'queued', at: new Date().toISOString() }).forEach(({ seq, copy }) => receiveDriveCopy({ chatId: pending.chatId, seq, driveCopy: copy }));
  writeJson(QUEUE_KEY, [...readQueue(), { ...pending, by: me }]);
  void drainDriveSaves(jwt);
}

export const readDriveMemory = (clientId: string): DriveSaveMemory | null => readJson<DriveSaveMemory | null>(memoryKey(clientId), null);

export function rememberDrivePlace(clientId: string, place: DrivePlace): void {
  const memory = readDriveMemory(clientId);
  writeJson(memoryKey(clientId), { serviceId: place.serviceId, folders: { ...(memory?.folders ?? {}), [place.serviceId]: place.folder } } satisfies DriveSaveMemory);
}
