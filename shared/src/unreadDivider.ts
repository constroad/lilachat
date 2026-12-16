/**
 * «2 mensajes sin leer» (IA link 346, José 15/12; prototype out_o9/v6): where the line goes when a chat opens with
 * something unread — before the oldest of the last N messages that are not mine. Taken once, when the chat opens:
 * it does not move while the person reads. PURE.
 */

export type UnreadDivider = { beforeId: string; label: string };

export function unreadDividerOf(messages: readonly { id: string; mine: boolean }[], unread: number): UnreadDivider | null {
  if (unread <= 0) return null;
  let counted = 0;
  let beforeId: string | null = null;
  for (let index = messages.length - 1; index >= 0 && counted < unread; index -= 1) {
    const message = messages[index];
    if (!message || message.mine) continue;
    counted += 1;
    beforeId = message.id;
  }
  if (!beforeId) return null;
  return { beforeId, label: `${counted} ${counted === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}` };
}
