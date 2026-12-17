import { dispatchAnswerOf, dispatchUploadOf, isDispatchWrite, resendWaitMs, writtenDispatchOf, type DispatchAnswer, type DispatchFailure, type DispatchTool } from './dispatchTools.js';
import type { KeptPlant } from './dispatchOffline.js';
import type { DriveUpload } from './driveUpload.js';
import { labOrdersOf } from './plantExtras.js';
import { plantQueueOf, type PlantDispatch, type PlantQueue } from './plantDispatch.js';

/**
 * Calling Portal's tools from a screen, the same in the app and the web: a request nobody answered goes again
 * with its SAME id, and what may have been saved is read instead of sent twice. PURE: the network comes by `port`.
 */
export type DispatchPort = {
  /** The server's answer as it came; null when nothing came back (no signal). `doneAt`: when it was really done, for one that waited here. */
  send(tool: DispatchTool, args: Record<string, unknown>, requestId: string, doneAt?: string): Promise<unknown>;
  newId(): string;
  wait(ms: number): Promise<void>;
  /** What waits on this device and since when its day is (`dispatchOffline`); without it, only the network. */
  kept?(): KeptPlant;
  discard?(id: string): Promise<void>;
};
/** The hour of a change that waited, and the phone's hour now: the server counts the time between them (`doneAtOf`). */
export const waitedSince = (doneAt: string | undefined): { done_at?: string; sent_at?: string } => (doneAt ? { done_at: doneAt, sent_at: new Date().toISOString() } : {});
const NOTHING_CAME = { error: 'no_answer', code: 'no_answer' };
/** Nothing is at stake in a read: it gives up sooner and never talks about saving. */
const READ_TRIES = 2;
const asRead = (failure: DispatchFailure): DispatchFailure => (failure.next === 'same' ? { ...failure, message: 'No pudimos leer los despachos. Revisa tu señal y actualiza.' } : failure);

export async function callDispatch<T>(port: DispatchPort, tool: DispatchTool, args: Record<string, unknown>, read: (data: unknown) => T | null): Promise<DispatchAnswer<T>> {
  const requestId = port.newId();
  const writes = isDispatchWrite(tool);
  for (let tries = 1; ; tries += 1) {
    const answer = dispatchAnswerOf((await port.send(tool, args, requestId)) ?? NOTHING_CAME, read);
    const wait = answer.ok || (!writes && tries >= READ_TRIES) ? null : resendWaitMs(answer, tries);
    if (wait === null) return answer.ok || writes ? answer : asRead(answer);
    await port.wait(wait);
  }
}

export type QueueAnswer = { ok: true; queue: PlantQueue } | DispatchFailure;
const NEVER_REPEATED: DispatchFailure = { ok: false, code: 'unreadable', message: 'No pudimos leer la respuesta. Actualiza la cola.', next: 'read' };

export async function readQueue(port: DispatchPort, day: string): Promise<QueueAnswer> {
  const answer = await callDispatch(port, 'cola_de_despachos', { fecha: day }, plantQueueOf);
  if (!answer.ok) return answer;
  return 'value' in answer ? { ok: true, queue: answer.value } : NEVER_REPEATED;
}

/** One unit with its photos and videos, as it stands in Portal. */
export async function readDispatch(port: DispatchPort, id: string): Promise<{ ok: true; dispatch: PlantDispatch } | DispatchFailure> {
  const answer = await callDispatch(port, 'cola_de_despachos', { despachoId: id }, plantQueueOf);
  if (!answer.ok) return answer;
  const dispatch = 'value' in answer ? answer.value.dispatches.find((row) => row.id === id) : undefined;
  return dispatch ? { ok: true, dispatch } : NEVER_REPEATED;
}

/** `dispatch` beside a failure: how it really stands, read again because the screen's was old or nobody knew. */
export type DispatchWriteAnswer = { ok: true; dispatch: PlantDispatch; code?: string } | (DispatchFailure & { dispatch?: PlantDispatch });

export async function writeDispatch(port: DispatchPort, tool: DispatchTool, id: string, args: Record<string, unknown> = {}): Promise<DispatchWriteAnswer> {
  const answer = await callDispatch(port, tool, { despachoId: id, ...args }, writtenDispatchOf);
  if (answer.ok && 'value' in answer) return { ok: true, dispatch: answer.value, ...(answer.code ? { code: answer.code } : {}) };
  // Saved but without its row, or not known: Portal's word is the only one.
  if (!answer.ok && (answer.next === 'stop' || answer.next === 'new')) return answer;
  const stands = await readDispatch(port, id);
  if (answer.ok) return stands;
  return stands.ok ? { ...answer, dispatch: stands.dispatch } : answer;
}

/** The permission for one photo or video, of a unit or of the laboratory (`labTarget`). A repeated one does not bring it again, so a new one is asked (agentes 16/12). */
export async function askUpload(port: DispatchPort, id: string, thermometer: boolean): Promise<{ ok: true; upload: DriveUpload } | DispatchFailure> {
  const orders = labOrdersOf(id);
  const ask = () => orders
    ? callDispatch(port, 'subir_foto_de_laboratorio', { pedidoIds: orders }, dispatchUploadOf)
    : callDispatch(port, 'subir_evidencia_de_despacho', { despachoId: id, clase: thermometer ? 'termometro' : 'evidencia' }, dispatchUploadOf);
  const first = await ask();
  const answer = first.ok && 'repeated' in first ? await ask() : first;
  if (!answer.ok) return answer;
  return 'value' in answer ? { ok: true, upload: answer.value } : NEVER_REPEATED;
}
