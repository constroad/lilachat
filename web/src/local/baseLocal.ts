import Dexie, { type DexieOptions, type Table } from 'dexie';
import type { OutboxItem } from '@lilachat/shared';
import type { ChatMessage, ChatSummary } from '../chat/types';
import { dropUnsent, forgetUnsent, keepUnsent, readUnsent } from './unsentCopy';

/**
 * La base local de la web (W1): IndexedDB es la fuente de la pantalla.
 *
 * Es el modelo de WhatsApp Web. El socket y la sincronización ESCRIBEN acá, y
 * la UI LEE de acá con consultas vivas: abrir un chat es leer local, sin
 * esqueletos ni ida y vuelta a la red.
 *
 * Reglas:
 * - **Una base por usuario** (`lilachat-<userId>`). Un navegador compartido no
 *   mezcla el historial de dos personas, y cerrar sesión borra la base entera.
 * - `mensajes` guarda SOLO lo confirmado por el server, con clave
 *   `[chatId+seq]`: el eco de `msg.new` y la página del historial pisan la
 *   misma fila en vez de duplicarla.
 * - Lo que todavía no confirmó vive en `cola`, con clave `clientKey`. Se junta
 *   con los mensajes recién al pintar.
 * - Un chat secreto llega como sobre (`envelope`, sin `body`): se guarda tal
 *   cual. La web no lo abre, así que nunca hay texto en claro que proteger.
 */
export type ValorMeta = { clave: string; valor: unknown };

export class BaseLocal extends Dexie {
  chats!: Table<ChatSummary, string>;
  mensajes!: Table<ChatMessage, [string, number]>;
  cola!: Table<OutboxItem, string>;
  meta!: Table<ValorMeta, string>;
  /** Closing the page empties it: its unsent messages keep a copy outside (`unsentCopy`). */
  inMemory = false;

  constructor(nombre: string, options?: DexieOptions) {
    super(nombre, options);
    this.version(1).stores({
      chats: 'id',
      mensajes: '[chatId+seq], chatId, clientKey',
      cola: 'clientKey, chatId, queuedAt',
      meta: 'clave',
    });
  }
}

export const nombreDeLaBase = (userId: string): string => `lilachat-${userId}`;

const abiertas = new Map<string, BaseLocal>();

/** La base de ESTE usuario, abierta una sola vez por pestaña. */
export function baseDe(userId: string): BaseLocal {
  const nombre = nombreDeLaBase(userId);
  let base = abiertas.get(nombre);
  if (!base) {
    base = new BaseLocal(nombre);
    abiertas.set(nombre, base);
  }
  return base;
}

/** A phone opens its base in well under a second; past this the browser is not going to answer. */
export const BASE_OPEN_WAIT_MS = 4000;

/**
 * The base to work with: this one or, when the browser does not open it, one in
 * memory that the server fills again. The screen only reads from here, so on
 * José's phone a base that never opened left his chats empty and said nothing,
 * also after closing the app (16/12): Chrome stays alive behind it.
 */
export async function usableBase(base: BaseLocal, waitMs = BASE_OPEN_WAIT_MS): Promise<BaseLocal> {
  let wait: ReturnType<typeof setTimeout> | undefined;
  const stuck = new Promise<never>((_, refuse) => {
    wait = setTimeout(() => refuse(new Error('the browser did not answer')), waitMs);
  });
  try {
    // Opened is not enough: a base can open and never answer a read.
    await Promise.race([base.open().then(() => base.meta.count()), stuck]);
    await Promise.race([bringUnsent(base), stuck]);
    return base;
  } catch (error) {
    // Signing out closes it on purpose: there is nothing to replace.
    if (abiertas.get(base.name) !== base) return base;
    console.warn('[base] the local base did not open, the chats stay in memory:', error instanceof Error ? error.message : error);
    const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb');
    const inMemory = new BaseLocal(base.name, { indexedDB: new IDBFactory(), IDBKeyRange });
    copyQueueOutside(inMemory);
    await bringUnsent(inMemory);
    // Signed out meanwhile: it is not put back.
    if (abiertas.get(base.name) !== base) return base;
    abiertas.set(base.name, inMemory);
    return inMemory;
  } finally {
    clearTimeout(wait);
  }
}

/** Every change of a queue in memory is copied outside, whoever makes it: sent, refused, retried, discarded or echoed. */
function copyQueueOutside(base: BaseLocal): void {
  base.inMemory = true;
  base.cola.hook('creating', (_key, item) => keepUnsent(base.name, item));
  base.cola.hook('updating', (changes, _key, item) => keepUnsent(base.name, { ...item, ...(changes as Partial<OutboxItem>) }));
  base.cola.hook('deleting', (key) => dropUnsent(base.name, key));
}

/** What an earlier page could not send goes back to the queue; a base on the disk keeps it from there on. */
async function bringUnsent(base: BaseLocal): Promise<void> {
  for (const item of readUnsent(base.name)) {
    if (!(await base.cola.get(item.clientKey))) await base.cola.put(item);
    if (!base.inMemory) dropUnsent(base.name, item.clientKey);
  }
}

/**
 * Cerrar sesión: la base se borra entera. El historial no se hereda en un
 * navegador, y lo próximo que pase puede ser que otra persona abra la pestaña.
 */
/** A write still on its way when logging out closed the base: it has nowhere to go, and that is not an error. */
export function ignoreClosedBase(error: unknown): void {
  if (error instanceof Error && error.name === Dexie.errnames.DatabaseClosed) return;
  throw error;
}

export async function borrarBaseDe(userId: string): Promise<void> {
  const nombre = nombreDeLaBase(userId);
  forgetUnsent(nombre);
  abiertas.get(nombre)?.close();
  abiertas.delete(nombre);
  await Dexie.delete(nombre);
}
