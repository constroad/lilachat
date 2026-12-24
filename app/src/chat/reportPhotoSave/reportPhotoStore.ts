import AsyncStorage from '@react-native-async-storage/async-storage';
import { ToastAndroid } from 'react-native';
import {
  newFieldJob,
  pendingReportCopies,
  REPORT_PHOTO_ACTION,
  REPORT_PHOTO_FAILED,
  REPORT_PHOTO_REMOVE,
  REPORT_PHOTO_REMOVE_FAILED,
  reportCopiesOf,
  reportPhotosPath,
  reportPhotoTargetsPath,
  rememberReportPhotoPlace,
  withoutReportCopy,
  type FieldJob,
  type FieldJobScope,
  type FieldJobVerdict,
  type ReportCopy,
  type ReportPhotoMemory,
  type ReportPhotoRemoval,
  type ReportPhotoRequest,
  type ReportPhotoTarget,
} from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { jsonCall, type JsonResult } from '../../api/jsonCall';
import { discardFieldWork, enqueueFieldWork, registerFieldHandler } from '../../spaces/clients/fieldQueueStore';
import { saveEditedMessage } from '../mensajesGuardados';

/**
 * «Agregar al informe» on the phone (José 23/12): the request goes by the field queue, so without signal it waits and
 * goes by itself. The bubble shows it at once («En cola» without signal); the server's `msg.reportCopy` corrects it.
 * A refusal puts the photos back as they were and says why. The sheet's reports are kept, so it opens offline.
 */
export type ReportPhotoPayload = { request: ReportPhotoRequest; label: string; previous: Record<string, ReportCopy[]>; by?: string };
type CopiesListener = (chatId: string, seq: number, copies: ReportCopy[]) => void;

const listeners = new Set<CopiesListener>();

/** The open chat hears the lists the phone writes (the queue's, a refusal's), as it hears the server's. */
export function onLocalReportCopies(listener: CopiesListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function putLocal(chatId: string, seq: number, copies: ReportCopy[]): void {
  void saveEditedMessage(chatId, seq, { reportCopies: copies });
  listeners.forEach((listener) => listener(chatId, seq, copies));
}

const say = (text: string) => ToastAndroid.show(text, ToastAndroid.LONG);
const post = <T,>(job: FieldJob, jwt: string, tail: string, body: object): Promise<JsonResult<T>> =>
  jsonCall<T>(`${BASE_URL}/api${reportPhotosPath(job.scope.spaceId, job.scope.clientId)}${tail}`, jwt, { method: 'POST', body: JSON.stringify(body) });
/** No signal or a busy server: it goes again; anything else is the server's last word. */
const passing = (reply: { status?: number }): FieldJobVerdict | null => {
  if (!reply.status) return { outcome: 'retry', reached: false };
  return reply.status >= 500 || reply.status === 429 ? { outcome: 'retry', reached: true } : null;
};

async function sendAdd(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const { request, label, previous, by } = job.payload as ReportPhotoPayload;
  const { chatId } = job.scope;
  // «Guardando» now that it goes: what waited «en cola» says so before the server's «done» (it may come first).
  pendingReportCopies({ request, label, previous, by: by ?? '', status: 'saving', at: new Date().toISOString() }).forEach(({ seq, reportCopies }) => putLocal(chatId, seq, reportCopies));
  const reply = await post<{ copies?: { seq: number; reportCopies: unknown }[] }>(job, jwt, '', request);
  if (reply.ok) {
    // Only what is final: a «saving» here can land after the socket already said «done» (Drive E2E 22/12).
    (reply.data.copies ?? []).forEach((one) => {
      const copies = reportCopiesOf(one.reportCopies);
      if (copies.find((copy) => copy.reportId === request.reportId && copy.tramoId === request.tramoId)?.status === 'done') putLocal(chatId, one.seq, copies);
    });
    return { outcome: 'done' };
  }
  const again = passing(reply);
  if (again) return again;
  request.seqs.forEach((seq) => putLocal(chatId, seq, previous[String(seq)] ?? []));
  say(reply.message ?? REPORT_PHOTO_FAILED);
  return { outcome: 'done' };
}
registerFieldHandler('report_photo', sendAdd);

async function sendRemove(job: FieldJob, jwt: string): Promise<FieldJobVerdict> {
  const reply = await post<{ ok?: boolean }>(job, jwt, '/remove', job.payload as ReportPhotoRemoval);
  if (reply.ok) return { outcome: 'done' };
  const again = passing(reply);
  if (again) return again;
  say(reply.message ?? REPORT_PHOTO_REMOVE_FAILED);
  return { outcome: 'done' };
}
registerFieldHandler('report_photo_remove', sendRemove);

/** Paints the bubbles at once and queues the request; `online` says «guardando» rather than «en cola». */
export async function queueReportPhotos(input: { scope: FieldJobScope; request: ReportPhotoRequest & { key: string }; label: string; previous: Record<string, ReportCopy[]>; me: string; online: boolean }): Promise<void> {
  const { scope, request, label, previous, me, online } = input;
  pendingReportCopies({ request, label, previous, by: me, status: online ? 'saving' : 'queued', at: new Date().toISOString() }).forEach(({ seq, reportCopies }) => putLocal(scope.chatId, seq, reportCopies));
  await enqueueFieldWork(newFieldJob({ key: request.key, kind: 'report_photo', scope, label: REPORT_PHOTO_ACTION, payload: { request, label, previous, by: me }, files: [], now: Date.now() }));
}

/**
 * «Quitar del informe» and «Deshacer»: the bubbles forget it at once. What still waits in the queue leaves it; the removal
 * goes behind it anyway, so an add already on its way is taken out when it lands (the server does that part).
 */
export async function queueReportRemoval(input: { scope: FieldJobScope; removal: ReportPhotoRemoval; lists: Record<string, ReportCopy[] | undefined>; addKey?: string }): Promise<void> {
  const { scope, removal, lists, addKey } = input;
  removal.seqs.forEach((seq) => putLocal(scope.chatId, seq, withoutReportCopy(lists[String(seq)], removal.reportId, removal.tramoId)));
  if (addKey) await discardFieldWork(addKey);
  const key = `rpr-${removal.reportId}-${removal.tramoId}-${removal.seqs.join('.')}-${Date.now()}`.slice(0, 120);
  await enqueueFieldWork(newFieldJob({ key, kind: 'report_photo_remove', scope, label: REPORT_PHOTO_REMOVE, payload: removal, files: [], now: Date.now() }));
}

const memoryKey = (clientId: string) => `obrix:report-photo:${clientId}`;

export async function readReportPhotoMemory(clientId: string): Promise<ReportPhotoMemory | null> {
  const raw = await AsyncStorage.getItem(memoryKey(clientId)).catch(() => null);
  try {
    const parsed = raw ? (JSON.parse(raw) as ReportPhotoMemory) : null;
    return parsed && typeof parsed.serviceId === 'string' && parsed.places && typeof parsed.places === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function rememberReportPhoto(clientId: string, serviceId: string, reportId: string, tramoId: string | null): Promise<ReportPhotoMemory> {
  const next = rememberReportPhotoPlace(await readReportPhotoMemory(clientId), serviceId, reportId, tramoId);
  await AsyncStorage.setItem(memoryKey(clientId), JSON.stringify(next)).catch(() => undefined);
  return next;
}

export type TargetsAnswer = { ok: true; targets: ReportPhotoTarget[]; /** Read from the phone's copy, without signal: when it was kept. */ keptAt?: string } | { ok: false; message: string };
type Kept = { targets: ReportPhotoTarget[]; at: string };
const targetsKey = (clientId: string, serviceId: string) => `obrix:report-targets:${clientId}:${serviceId}`;

async function keptTargets(clientId: string, serviceId: string): Promise<Kept | null> {
  const raw = await AsyncStorage.getItem(targetsKey(clientId, serviceId)).catch(() => null);
  try {
    const kept = raw ? (JSON.parse(raw) as Kept) : null;
    return kept && Array.isArray(kept.targets) ? kept : null;
  } catch {
    return null;
  }
}

/** The service's drafts for the sheet: fresh from the server, kept for the next time without signal. */
export async function readReportTargets(target: { jwt: string; spaceId: string; clientId: string }, serviceId: string): Promise<TargetsAnswer> {
  const reply = await jsonCall<{ targets?: ReportPhotoTarget[] }>(`${BASE_URL}/api${reportPhotoTargetsPath(target.spaceId, target.clientId, serviceId)}`, target.jwt);
  if (reply.ok && Array.isArray(reply.data.targets)) {
    void AsyncStorage.setItem(targetsKey(target.clientId, serviceId), JSON.stringify({ targets: reply.data.targets, at: new Date().toISOString() } satisfies Kept)).catch(() => undefined);
    return { ok: true, targets: reply.data.targets };
  }
  const kept = !reply.ok && !reply.status ? await keptTargets(target.clientId, serviceId) : null;
  if (kept) return { ok: true, targets: kept.targets, keptAt: kept.at };
  return { ok: false, message: reply.ok ? REPORT_PHOTO_FAILED : (reply.message ?? 'No se pudieron traer los informes.') };
}
