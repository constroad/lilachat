import { suscribirTarjeta, type Debt } from '@lilachat/shared';
import type { DebtReply } from './debtsApi';

/**
 * One copy of each debt for the whole app: the fixed summary of its chat, the
 * card of every movement and «Movimientos» read it here, so a chat with forty
 * cards asks once. It stays in memory, and a recycled cell draws at once.
 */
/** `undefined`: not read yet. `null`: it is gone. `failed`: the last read did not arrive. */
export type DebtEntry = { debt: Debt | null | undefined; failed: boolean };
type Read = () => Promise<DebtReply>;
/** `version` grows with every write, so a read that left before it is discarded. */
type Watched = { listeners: Set<() => void>; read: Read; stop: () => void };

const NOT_READ: DebtEntry = { debt: undefined, failed: false };
const entries = new Map<string, DebtEntry>();
const versions = new Map<string, number>();
const watched = new Map<string, Watched>();
const loading = new Map<string, Promise<void>>();
/** Asked again while a read was on its way: that one may have missed the change. */
const pendingReload = new Set<string>();

/** The same object until something changes: `useSyncExternalStore` compares by reference. */
export const debtEntry = (id: string): DebtEntry => entries.get(id) ?? NOT_READ;

function publish(id: string, entry: DebtEntry): void {
  entries.set(id, entry);
  watched.get(id)?.listeners.forEach((listener) => listener());
}

/** What a write answered: it wins over any read that left before it. */
export function keepDebt(debt: Debt): void {
  versions.set(debt.id, (versions.get(debt.id) ?? 0) + 1);
  publish(debt.id, { debt, failed: false });
}

/** A row of the list, which comes without files: only where nothing better is known. */
export function seedDebt(debt: Debt): void {
  if (!entries.get(debt.id)?.debt) publish(debt.id, { debt, failed: false });
}

function entryAfter(id: string, reply: DebtReply): DebtEntry {
  if (reply.ok) return { debt: reply.data.debt, failed: false };
  return reply.status === 404 ? { debt: null, failed: false } : { debt: debtEntry(id).debt, failed: true };
}

async function readOnce(id: string, read: Read): Promise<void> {
  const version = versions.get(id) ?? 0;
  const reply = await read();
  if ((versions.get(id) ?? 0) === version) publish(id, entryAfter(id, reply));
  else pendingReload.add(id);
}

/** Reads it again; two calls at once share the request, and one that arrives late asks once more. */
export function reloadDebt(id: string, read: Read): Promise<void> {
  const running = loading.get(id);
  if (running) {
    pendingReload.add(id);
    return running;
  }
  const run = readOnce(id, read).finally(() => {
    loading.delete(id);
    if (pendingReload.delete(id) && watched.has(id)) void reloadDebt(id, watched.get(id)!.read);
  });
  loading.set(id, run);
  return run;
}

/** Someone looks at this debt: the first one reads it and listens to the server; the last one to leave stops listening. */
export function watchDebt(id: string, read: Read, listener: () => void): () => void {
  let current = watched.get(id);
  if (!current) {
    current = { listeners: new Set(), read, stop: suscribirTarjeta('deuda', id, () => void reloadDebt(id, watched.get(id)?.read ?? read)) };
    watched.set(id, current);
    void reloadDebt(id, read);
  }
  const mine = current;
  mine.read = read;
  mine.listeners.add(listener);
  return () => {
    mine.listeners.delete(listener);
    if (mine.listeners.size > 0 || watched.get(id) !== mine) return;
    mine.stop();
    watched.delete(id);
  };
}

/** My debts as «Deudas» last showed them. */
let listed: readonly Debt[] | null = null;
export const listedDebts = (): readonly Debt[] | null => listed;
export function keepListedDebts(debts: readonly Debt[]): void {
  listed = debts;
  debts.forEach(seedDebt);
}

/** Signing out: the amounts belong to whoever left. */
export function forgetDebts(): void {
  watched.forEach((one) => one.stop());
  [entries, versions, watched, loading, pendingReload].forEach((memory) => memory.clear());
  listed = null;
}
