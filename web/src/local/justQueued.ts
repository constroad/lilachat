import type { OutboxItem } from '@lilachat/shared';

/**
 * The texts sent a moment ago that the browser base may not show yet (José 22/12: «se siente lento»).
 * Writing to IndexedDB and reading it back took 100-160 ms on a computer and 400-600 ms on a phone:
 * the field emptied and nothing showed until then, and the flight (CHAT-MOTION e) left late. The row
 * is drawn from here in the same commit as the tap, with the same `clientKey` it keeps in the base.
 */
export class JustQueued {
  private items: OutboxItem[] = [];
  private listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly snapshot = (): OutboxItem[] => this.items;

  /** Only a text: reactions, edits and other kinds draw as they did. */
  add(item: OutboxItem): void {
    if (item.kind !== 'text') return;
    this.items = [...this.items, item];
    this.notify();
  }

  /** The write to the base failed: the text is not queued, so it is not drawn. */
  drop(clientKey: string): void {
    this.keep((one) => one.clientKey !== clientKey);
  }

  /** What the base already shows, in its queue or confirmed, is drawn from there from now on. */
  settle(queuedKeys: readonly string[], confirmedKeys: readonly (string | undefined)[] = []): void {
    const seen = new Set([...queuedKeys, ...confirmedKeys]);
    this.keep((one) => !seen.has(one.clientKey));
  }

  private keep(test: (one: OutboxItem) => boolean): void {
    const next = this.items.filter(test);
    if (next.length === this.items.length) return;
    this.items = next;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

/** The chat's queue as the base read it, plus its texts sent since that the base does not show yet. PURE. */
export function withJustQueued(queue: OutboxItem[], fresh: readonly OutboxItem[], chatId: string): OutboxItem[] {
  const inQueue = new Set(queue.map((one) => one.clientKey));
  const missing = fresh.filter((one) => one.chatId === chatId && !inQueue.has(one.clientKey));
  return missing.length ? [...queue, ...missing] : queue;
}

/** One per tab: `encolarEnvio` writes it, the open conversation reads it. */
export const justQueued = new JustQueued();
