import type { OutboxItem } from '@lilachat/shared';

/**
 * The door to the send queue for components far from the sync hook (the sticker and GIF panels, «Reenviar»):
 * the hook that owns the local base opens it, and whoever sends a sticker, a GIF or a forward queues it here
 * like a text (José 18/12: nothing sent without signal may fail outright).
 */
let door: ((item: OutboxItem) => Promise<void>) | null = null;

export function openQueueDoor(enqueue: (item: OutboxItem) => Promise<void>): () => void {
  door = enqueue;
  return () => {
    if (door === enqueue) door = null;
  };
}

/** `false` while no chat is open for sending (no local base yet): the caller says so. */
export async function queueOutbox(item: OutboxItem): Promise<boolean> {
  if (!door) return false;
  await door(item);
  return true;
}
