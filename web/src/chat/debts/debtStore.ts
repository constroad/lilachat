import { useCallback, useSyncExternalStore } from 'react';
import { suscribirTarjeta, type Debt } from '@lilachat/shared';
import { fetchDebt } from './debtsApi';

/**
 * Each debt in memory, shared by the fixed summary and every movement card of
 * its chat: one request per debt, never one per card. `ref.changed` reads it
 * again, and the answer of each write (which brings the whole debt) goes in
 * with `receiveDebt`. What was seen stays on screen while the new one arrives.
 */
export type DebtState = { status: 'loading' | 'ready' | 'error' | 'gone'; debt: Debt | null; message?: string };

const LOADING: DebtState = { status: 'loading', debt: null };
const NOT_FOUND = 404;
const states = new Map<string, DebtState>();
const listeners = new Map<string, Set<() => void>>();
const tokens = new Map<string, string>();
const inFlight = new Map<string, Promise<void>>();
/** Asked while a read was on its way: that read may be older than the change, so one more follows. */
const askedAgain = new Set<string>();
/** How many times each debt was written here: a read that started before a write does not cover it. */
const writes = new Map<string, number>();
const unsubscribeLive = new Map<string, () => void>();

function setState(id: string, next: DebtState): void {
  states.set(id, next);
  listeners.get(id)?.forEach((listener) => listener());
}

async function readDebt(id: string): Promise<void> {
  const jwt = tokens.get(id);
  if (!jwt) return;
  const writesBefore = writes.get(id) ?? 0;
  const response = await fetchDebt(jwt, id);
  if ((writes.get(id) ?? 0) !== writesBefore) return;
  if (response.ok) return setState(id, { status: 'ready', debt: response.data.debt });
  if (response.status === NOT_FOUND) return setState(id, { status: 'gone', debt: null });
  // Without signal what was already seen stays.
  if (!states.get(id)?.debt) setState(id, { status: 'error', debt: null, message: response.message });
}

/** Reads the debt; one already on its way is shared, and followed by another when something changed meanwhile. */
export function loadDebt(jwt: string, id: string): Promise<void> {
  tokens.set(id, jwt);
  const pending = inFlight.get(id);
  if (pending) return pending;
  if (states.get(id)?.status === 'error') setState(id, LOADING);
  const request = readDebt(id).finally(() => {
    inFlight.delete(id);
    if (askedAgain.delete(id)) void loadDebt(tokens.get(id) ?? jwt, id);
  });
  inFlight.set(id, request);
  return request;
}

/** `ref.changed` of this debt. */
function onDebtChanged(id: string): void {
  if (inFlight.has(id)) askedAgain.add(id);
  else void loadDebt(tokens.get(id) ?? '', id);
}

/** The answer of a write: the newest there is. */
export function receiveDebt(debt: Debt): void {
  writes.set(debt.id, (writes.get(debt.id) ?? 0) + 1);
  setState(debt.id, { status: 'ready', debt });
}

/** The first one to look at a debt reads it and listens to its changes; the last one to leave stops listening. */
function subscribeTo(jwt: string, id: string, listener: () => void): () => void {
  const set = listeners.get(id) ?? new Set<() => void>();
  set.add(listener);
  listeners.set(id, set);
  if (set.size === 1) {
    unsubscribeLive.set(id, suscribirTarjeta('deuda', id, () => onDebtChanged(id)));
    if (jwt) void loadDebt(jwt, id);
  }
  return () => {
    set.delete(listener);
    if (set.size > 0) return;
    unsubscribeLive.get(id)?.();
    unsubscribeLive.delete(id);
  };
}

const nothingToStop = () => undefined;

/** One debt, live. Without an id (a chat that is not a debt) it reads nothing. */
export function useDebt(jwt: string, id: string | undefined): { state: DebtState; reload: () => void } {
  const subscribe = useCallback((listener: () => void) => (id ? subscribeTo(jwt, id, listener) : nothingToStop), [jwt, id]);
  const state = useSyncExternalStore(subscribe, () => (id ? (states.get(id) ?? LOADING) : LOADING));
  const reload = useCallback(() => {
    if (id && jwt) void loadDebt(jwt, id);
  }, [jwt, id]);
  return { state, reload };
}

/** Tests start clean. */
export function forgetDebts(): void {
  unsubscribeLive.forEach((stop) => stop());
  for (const memory of [states, listeners, tokens, inFlight, writes, unsubscribeLive]) memory.clear();
  askedAgain.clear();
}
