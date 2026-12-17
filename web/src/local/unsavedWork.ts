import { useSyncExternalStore } from 'react';

/**
 * What would be lost if the page closed now (José 16/12): not sent, and not kept by the browser.
 * A `form` is one open with something written: it says nothing, but nothing reloads over it.
 * `saving` is being written; `refused` the browser did not take, and only sending it saves it.
 */
export type UnsavedKind = 'file' | 'message' | 'report' | 'form';
type Unsaved = { kind: UnsavedKind; state: 'saving' | 'refused' };

let works: ReadonlyMap<string, Unsaved> = new Map();
const listeners = new Set<() => void>();
const change = (next: ReadonlyMap<string, Unsaved>) => {
  works = next;
  listeners.forEach((listener) => listener());
};

export const markUnsaved = (key: string, kind: UnsavedKind, state: Unsaved['state']): void => change(new Map(works).set(key, { kind, state }));

/** Kept, sent or discarded: closing the page loses nothing of it. */
export function markSafe(key: string): void {
  if (!works.has(key)) return;
  const next = new Map(works);
  next.delete(key);
  change(next);
}

/** Waits for the browser's word on something just written. */
export async function watchKeeping(key: string, kind: UnsavedKind, kept: Promise<boolean>): Promise<void> {
  markUnsaved(key, kind, 'saving');
  const mine = works.get(key);
  const safe = await kept;
  // Sent, discarded or written again meanwhile: that is what counts.
  if (works.get(key) !== mine) return;
  if (safe) markSafe(key);
  else markUnsaved(key, kind, 'refused');
}

export const hasUnsavedWork = (): boolean => works.size > 0;

const counted = (count: number, one: string, many: string) => (count === 0 ? [] : [`${count} ${count === 1 ? one : many}`]);

/** «2 archivos, 1 mensaje y los cambios de un informe»; empty when the browser kept everything. */
export function refusedText(all: Iterable<Unsaved> = works.values()): string {
  const kinds = [...all].filter((one) => one.state === 'refused').map((one) => one.kind);
  const of = (kind: UnsavedKind) => kinds.filter((one) => one === kind).length;
  const parts = [...counted(of('file'), 'archivo', 'archivos'), ...counted(of('message'), 'mensaje', 'mensajes'), ...counted(of('form'), 'registro', 'registros'), ...(of('report') ? ['los cambios de un informe'] : [])];
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : (parts[0] ?? '');
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useRefusedText = (): string => useSyncExternalStore(subscribe, () => refusedText());
