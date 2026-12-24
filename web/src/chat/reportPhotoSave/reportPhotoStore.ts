import {
  pendingReportCopies,
  REPORT_PHOTO_FAILED,
  REPORT_PHOTO_REMOVE_FAILED,
  reportCopiesOf,
  reportPhotosPath,
  reportPhotoTargetsPath,
  rememberReportPhotoPlace,
  withoutReportCopy,
  type ReportCopy,
  type ReportPhotoMemory,
  type ReportPhotoRemoval,
  type ReportPhotoRequest,
  type ReportPhotoTarget,
} from '@lilachat/shared';
import { api } from '../../api';
import { readJson, writeJson } from '../driveSave/driveSaveStore';

/**
 * «Agregar al informe» on the web (José 23/12): `msg.reportCopy` (the server's) and the lists the page writes itself
 * reach the local base and the open bubble through here. Without signal the request waits in this browser and goes
 * when the network comes back; a refusal puts the photos back as they were and says why.
 */
export type ReportCopiesChange = { chatId: string; seq: number; reportCopies: ReportCopy[] };
type Where = { spaceId: string; clientId: string; chatId: string };
type PendingAdd = Where & { kind: 'add'; key: string; request: ReportPhotoRequest; label: string; previous: Record<string, ReportCopy[]>; by?: string };
type PendingRemoval = Where & { kind: 'remove'; key: string; removal: ReportPhotoRemoval };
type Pending = PendingAdd | PendingRemoval;

const listeners = new Set<(change: ReportCopiesChange) => void>();
const refusals = new Set<(message: string) => void>();
const QUEUE_KEY = 'obrix.reportPhoto.queue';
const memoryKey = (clientId: string) => `obrix.reportPhoto.memory.${clientId}`;
const targetsKey = (clientId: string, serviceId: string) => `obrix.reportPhoto.targets.${clientId}.${serviceId}`;

export function receiveReportCopies(raw: { chatId?: unknown; seq?: unknown; reportCopies?: unknown }): void {
  if (typeof raw.chatId !== 'string' || typeof raw.seq !== 'number') return;
  const change: ReportCopiesChange = { chatId: raw.chatId, seq: raw.seq, reportCopies: reportCopiesOf(raw.reportCopies) };
  listeners.forEach((listener) => listener(change));
}

export function subscribeReportCopies(listener: (change: ReportCopiesChange) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The open conversation says a refusal in its notice. */
export function subscribeReportRefusal(listener: (message: string) => void): () => void {
  refusals.add(listener);
  return () => void refusals.delete(listener);
}

const readQueue = (): Pending[] => readJson<Pending[]>(QUEUE_KEY, []);
const isOnline = () => typeof navigator === 'undefined' || navigator.onLine;
const refuse = (message: string) => refusals.forEach((listener) => listener(message));
const isPassing = (status?: number) => !status || status >= 500 || status === 429;

async function sendAdd(pending: PendingAdd, jwt: string): Promise<boolean> {
  const { spaceId, clientId, chatId, request, label, previous, by } = pending;
  // «Guardando» now that it goes: what waited «en cola» says so before the server's «done» (it may come first).
  pendingReportCopies({ request, label, previous, by: by ?? '', status: 'saving', at: new Date().toISOString() }).forEach(({ seq, reportCopies }) => receiveReportCopies({ chatId, seq, reportCopies }));
  const reply = await api<{ copies?: { seq: number; reportCopies: unknown }[] }>(reportPhotosPath(spaceId, clientId), { method: 'POST', body: request, jwt });
  if (reply.ok) {
    // Only what is final: a «saving» here can land after the socket already said «done».
    (reply.data.copies ?? []).forEach((one) => {
      const copies = reportCopiesOf(one.reportCopies);
      if (copies.find((copy) => copy.reportId === request.reportId && copy.tramoId === request.tramoId)?.status === 'done') receiveReportCopies({ chatId, seq: one.seq, reportCopies: copies });
    });
    return true;
  }
  if (isPassing(reply.status)) return false;
  request.seqs.forEach((seq) => receiveReportCopies({ chatId, seq, reportCopies: previous[String(seq)] ?? [] }));
  refuse(reply.message ?? REPORT_PHOTO_FAILED);
  return true;
}

async function sendRemoval(pending: PendingRemoval, jwt: string): Promise<boolean> {
  const reply = await api<{ ok?: boolean }>(`${reportPhotosPath(pending.spaceId, pending.clientId)}/remove`, { method: 'POST', body: pending.removal, jwt });
  if (reply.ok) return true;
  if (isPassing(reply.status)) return false;
  refuse(reply.message ?? REPORT_PHOTO_REMOVE_FAILED);
  return true;
}

/** `true`: done or refused for good (said); `false`: it never reached the server and waits. */
const sendOne = (pending: Pending, jwt: string): Promise<boolean> => (pending.kind === 'add' ? sendAdd(pending, jwt) : sendRemoval(pending, jwt));

let draining = false;

/** Sends what waits, oldest first; stops at the first that does not reach the server. */
export async function drainReportPhotos(jwt: string): Promise<void> {
  if (draining || !jwt) return;
  draining = true;
  try {
    for (const pending of readQueue()) {
      if (!(await sendOne(pending, jwt))) return;
      writeJson(QUEUE_KEY, readQueue().filter((one) => one.key !== pending.key));
    }
  } finally {
    draining = false;
  }
}

/** Paints the bubbles at once, keeps the request and sends it now if it can. */
export function queueReportPhotos(input: Where & { request: ReportPhotoRequest & { key: string }; label: string; previous: Record<string, ReportCopy[]>; jwt: string; me: string }): void {
  const { jwt, me, request, label, previous, ...where } = input;
  pendingReportCopies({ request, label, previous, by: me, status: isOnline() ? 'saving' : 'queued', at: new Date().toISOString() }).forEach(({ seq, reportCopies }) => receiveReportCopies({ chatId: where.chatId, seq, reportCopies }));
  writeJson(QUEUE_KEY, [...readQueue(), { ...where, kind: 'add', key: request.key, request, label, previous, by: me } satisfies PendingAdd]);
  void drainReportPhotos(jwt);
}

/**
 * «Quitar del informe» and «Deshacer»: the bubbles forget it at once; an add still waiting here leaves the queue, and the
 * removal goes behind it anyway, so one already on its way is taken out when it lands (the server does that part).
 */
export function queueReportRemoval(input: Where & { removal: ReportPhotoRemoval; lists: Record<string, ReportCopy[] | undefined>; addKey?: string; jwt: string }): void {
  const { jwt, removal, lists, addKey, ...where } = input;
  removal.seqs.forEach((seq) => receiveReportCopies({ chatId: where.chatId, seq, reportCopies: withoutReportCopy(lists[String(seq)], removal.reportId, removal.tramoId) }));
  const key = `rpr-${removal.reportId}-${removal.tramoId}-${removal.seqs.join('.')}-${Date.now()}`;
  writeJson(QUEUE_KEY, [...readQueue().filter((one) => one.key !== addKey || draining), { ...where, kind: 'remove', key, removal } satisfies PendingRemoval]);
  void drainReportPhotos(jwt);
}

export const readReportPhotoMemory = (clientId: string): ReportPhotoMemory | null => readJson<ReportPhotoMemory | null>(memoryKey(clientId), null);

export function rememberReportPhoto(clientId: string, serviceId: string, reportId: string, tramoId: string | null): void {
  writeJson(memoryKey(clientId), rememberReportPhotoPlace(readReportPhotoMemory(clientId), serviceId, reportId, tramoId));
}

export type TargetsAnswer = { ok: true; targets: ReportPhotoTarget[]; keptAt?: string } | { ok: false; message: string };
type Kept = { targets: ReportPhotoTarget[]; at: string };

/** The service's drafts for the dialog: fresh from the server, kept in this browser for the next time without signal. */
export async function readReportTargets(target: { jwt: string; spaceId: string; clientId: string }, serviceId: string): Promise<TargetsAnswer> {
  const reply = await api<{ targets?: ReportPhotoTarget[] }>(reportPhotoTargetsPath(target.spaceId, target.clientId, serviceId), { jwt: target.jwt });
  if (reply.ok && Array.isArray(reply.data.targets)) {
    writeJson(targetsKey(target.clientId, serviceId), { targets: reply.data.targets, at: new Date().toISOString() } satisfies Kept);
    return { ok: true, targets: reply.data.targets };
  }
  const kept = !reply.ok && !reply.status ? readJson<Kept | null>(targetsKey(target.clientId, serviceId), null) : null;
  if (kept && Array.isArray(kept.targets)) return { ok: true, targets: kept.targets, keptAt: kept.at };
  return { ok: false, message: reply.ok ? REPORT_PHOTO_FAILED : (reply.message ?? 'No se pudieron traer los informes.') };
}
