import Dexie, { type DexieOptions, type Table } from 'dexie';
import { markBoot } from '../boot/bootTrace';
import type { OutboxItem } from '@lilachat/shared';
import type { ChatMessage, ChatSummary } from '../chat/types';
import { dropAside, forgetAside, readAside } from './asideStore';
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
export function usableBase(base: BaseLocal, waitMs = BASE_OPEN_WAIT_MS): Promise<BaseLocal> {
  // Asked once per base: the chats and the report queue get the same answer, and the same base in memory.
  const asked = usable.get(base) ?? findUsable(base, waitMs);
  usable.set(base, asked);
  return asked;
}
const usable = new WeakMap<BaseLocal, Promise<BaseLocal>>();

async function findUsable(base: BaseLocal, waitMs: number): Promise<BaseLocal> {
  let wait: ReturnType<typeof setTimeout> | undefined;
  const stuck = new Promise<never>((_, refuse) => {
    wait = setTimeout(() => refuse(new Error('the browser did not answer')), waitMs);
  });
  try {
    // Opened is not enough: a base can open and never answer a read.
    await Promise.race([base.open().then(() => base.meta.count()), stuck]);
    await Promise.race([bringUnsent(base), stuck]);
    await bringReports(base);
    markBoot('base-disk');
    return base;
  } catch (error) {
    // Signing out closes it on purpose: there is nothing to replace.
    if (abiertas.get(base.name) !== base) return base;
    console.warn('[base] the local base did not open, the chats stay in memory:', error instanceof Error ? error.message : error);
    const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb');
    markBoot('base-memory');
    const inMemory = new BaseLocal(base.name, { indexedDB: new IDBFactory(), IDBKeyRange });
    copyQueueOutside(inMemory);
    // It is the answer already: asking again would bring back what was sent meanwhile.
    usable.set(inMemory, Promise.resolve(inMemory));
    await bringUnsent(inMemory);
    await bringReports(inMemory);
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

/** The forms of the ⚡ kept for when there is no signal, apart: their photos are never read with the reports (`commands/offline`). */
export const formsAsideOf = (baseName: string): string => `${baseName}-forms`;

/** The reports' part of `meta` (`reportQueueStore`) that a base in memory keeps outside under this prefix. */
export const REPORT_ASIDE = 'report:';
export const REPORT_QUEUE_KEY = 'report-queue';
/** The other storage answers in a moment; if it does not, the chats do not wait for it. */
const ASIDE_WAIT_MS = 2000;

/** The unsent reports an earlier page left outside go back in, after what this base already had. Never throws. */
async function bringReports(base: BaseLocal): Promise<void> {
  const late = new Promise<[]>((resolve) => setTimeout(() => resolve([]), ASIDE_WAIT_MS));
  const left = (await Promise.race([readAside(base.name), late])).filter((one) => one.key.startsWith(REPORT_ASIDE));
  try {
    for (const { key, info, blob } of left) {
      const row = key.slice(REPORT_ASIDE.length);
      await base.meta.put({ clave: row, valor: row === REPORT_QUEUE_KEY ? withoutRepeats((await base.meta.get(row))?.valor, info) : (blob ?? info) });
    }
    if (!base.inMemory) left.forEach((one) => void dropAside(base.name, one.key));
  } catch (error) {
    console.warn('[base] the unsent reports stay outside:', error instanceof Error ? error.message : error);
  }
}

/** Both lists of saves; one in the two is the one left outside, which is newer. */
function withoutRepeats(here: unknown, outside: unknown): { clientKey: string }[] {
  const listOf = (value: unknown) => (Array.isArray(value) ? (value as { clientKey: string }[]) : []);
  return [...new Map([...listOf(here), ...listOf(outside)].map((save) => [save.clientKey, save])).values()];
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
  // Last and with a limit: a storage that does not answer cannot keep the session open.
  await Promise.race([Promise.all([forgetAside(nombre), forgetAside(formsAsideOf(nombre))]), new Promise((resolve) => setTimeout(resolve, ASIDE_WAIT_MS))]);
}
