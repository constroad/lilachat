import {
  aplicarReaccion,
  enqueueAction,
  isActionKind,
  nextPending,
  resolveOutcome,
  retryBlockRefused,
  type OutboxEffect,
  type OutboxItem,
  type SendOutcome,
} from '@lilachat/shared';
import type { BaseLocal } from './baseLocal';
import { dropUnsent, keepUnsent } from './unsentCopy';
import { justQueued } from './justQueued';
import type { ChatMessage } from '../chat/types';

/**
 * La cola de envío de la web (W1), sobre el MISMO motor que la app
 * (`shared/outbox.ts`): `clientKey` que no cambia, duplicado = éxito, un
 * rechazo permanente no traba a los de atrás y 401 marca todo sin borrar.
 *
 * Lo nuevo es que vive en IndexedDB: cerrar la pestaña sin red ya no pierde
 * lo escrito, y se manda al volver.
 */

const enOrden = (cola: OutboxItem[]) => [...cola].sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));

export async function encolarEnvio(base: BaseLocal, item: OutboxItem): Promise<void> {
  // First outside the base: while the browser does not answer, this write waits, and the base in memory picks it up from there.
  keepUnsent(base.name, item);
  // Drawn at once, before the base answers: the row and its flight do not wait for IndexedDB (José 22/12).
  justQueued.add(item);
  await base.transaction('rw', base.cola, async () => {
    const actual = await base.cola.toArray();
    const next = enqueueAction(actual, item);
    if (next === actual) return;
    // The last word wins: a new reaction or edit of a message replaces the queued one (`enqueueAction`).
    const quedan = new Set(next.map((uno) => uno.clientKey));
    for (const uno of actual) if (!quedan.has(uno.clientKey)) await base.cola.delete(uno.clientKey);
    await base.cola.put(item);
  }).catch((error: unknown) => {
    justQueued.drop(item.clientKey);
    throw error;
  });
  if (!base.inMemory) dropUnsent(base.name, item.clientKey);
}

export const reintentarEnvio = (base: BaseLocal, clientKey: string) =>
  base.cola.where('clientKey').equals(clientKey).modify((item: OutboxItem) => {
    delete item.fallo;
    item.attempts = 0;
  });

/**
 * What a block refused goes again (Aracely 24/12: unblocked, her messages stayed «No se envió» for good): on every
 * connect, and for that chat when it changes, which is how the server tells both sides of an unblock. The next
 * drain sends them; still blocked, the server refuses again and the bubble stays as it was.
 */
export async function retryBlockRefusedSends(base: BaseLocal, chatId?: string): Promise<void> {
  await base.transaction('rw', base.cola, async () => {
    const queue = await base.cola.toArray();
    const next = retryBlockRefused(queue, chatId);
    if (next === queue) return;
    for (const [index, item] of next.entries()) if (item !== queue[index]) await base.cola.put(item);
  });
}

export const descartarEnvio = (base: BaseLocal, clientKey: string) => base.cola.delete(clientKey);

/** Lo confirmado pasa a los mensajes con su `seq`: el eco de `msg.new` lo completa. */
function confirmado(item: OutboxItem, seq: number, yo: string): ChatMessage {
  return {
    chatId: item.chatId,
    seq,
    senderId: yo,
    clientKey: item.clientKey,
    kind: item.kind,
    body: item.body,
    ...(item.location ? { location: { lat: item.location.lat, lng: item.location.lng, accuracy: item.location.accuracy } } : {}),
    menciones: item.menciones,
    replyToSeq: item.replyToSeq,
    at: item.queuedAt,
  };
}

/** A confirmed reaction, edit or delete lands in the base at once; the echo only repeats it. */
async function applyConfirmedAction(base: BaseLocal, item: OutboxItem, yo: string): Promise<void> {
  const target = item.target;
  if (!target) return;
  const key: [string, number] = [item.chatId, target.seq];
  if (item.kind === 'react') {
    const found = await base.mensajes.get(key);
    if (found) await base.mensajes.update(key, { reacciones: aplicarReaccion(found.reacciones, yo, target.emoji ?? null, item.queuedAt) });
  } else if (item.kind === 'edit' && target.body) {
    await base.mensajes.update(key, { body: target.body, editedAt: item.queuedAt });
  } else if (item.kind === 'delete') {
    const found = await base.mensajes.get(key);
    if (found) {
      const { body: _body, media: _media, envelope: _envelope, ...rest } = found;
      await base.mensajes.put({ ...rest, deletedAt: item.queuedAt });
    }
  }
}

async function aplicarEfecto(base: BaseLocal, item: OutboxItem, efecto: OutboxEffect, yo: string): Promise<void> {
  await base.transaction('rw', base.cola, base.mensajes, async () => {
    if (efecto.action === 'confirm') {
      await base.cola.delete(item.clientKey);
      if (isActionKind(item.kind)) return applyConfirmedAction(base, item, yo);
      const yaEsta = await base.mensajes.get([item.chatId, efecto.seq]);
      // A 409 confirms with no `seq` (0): the message comes with its `msg.new`.
      if (!yaEsta && efecto.seq > 0 && (item.kind === 'text' || item.kind === 'location')) await base.mensajes.put(confirmado(item, efecto.seq, yo));
    } else if (efecto.action === 'fail') {
      // A refused reaction, edit or delete has no bubble to mark «No se envió»: it leaves and the reason is said.
      if (isActionKind(item.kind)) await base.cola.delete(item.clientKey);
      else await base.cola.update(item.clientKey, { fallo: efecto.reason });
    } else if (efecto.action === 'retry') {
      await base.cola.update(item.clientKey, { attempts: item.attempts + 1 });
    } else {
      await base.cola.toCollection().modify((uno: OutboxItem) => {
        if (!uno.fallo) uno.fallo = efecto.reason;
      });
    }
  });
}

/** Un drenado por base a la vez: dos en paralelo mandarían dos veces lo mismo. */
const enCurso = new WeakMap<BaseLocal, Promise<{ reintentarEn?: number }>>();

/**
 * Manda lo pendiente, en orden, hasta vaciar o hasta que falte la red. Nunca
 * lanza. Devuelve en cuánto reintentar si quedó algo por la red.
 */
export function drenarCola(params: {
  base: BaseLocal;
  yo: string;
  enviar: (item: OutboxItem) => Promise<SendOutcome>;
  /** An action the server refused for good: why (José 18/12). */
  alFallarAccion?: (motivo: string) => void;
}): Promise<{ reintentarEn?: number }> {
  const actual = enCurso.get(params.base);
  if (actual) return actual;
  const corrida = drenar(params).finally(() => enCurso.delete(params.base));
  enCurso.set(params.base, corrida);
  return corrida;
}

async function drenar({ base, yo, enviar, alFallarAccion }: Parameters<typeof drenarCola>[0]): Promise<{ reintentarEn?: number }> {
  for (;;) {
    const siguiente = nextPending(enOrden(await base.cola.toArray()));
    if (!siguiente) return {};
    const efecto = resolveOutcome(siguiente, await enviar(siguiente).catch((): SendOutcome => ({ status: 'unreachable' })));
    await aplicarEfecto(base, siguiente, efecto, yo);
    if (efecto.action === 'fail' && isActionKind(siguiente.kind)) alFallarAccion?.(efecto.reason);
    if (efecto.action === 'retry') return { reintentarEn: efecto.delayMs };
    if (efecto.action === 'fail-all') return {};
  }
}
