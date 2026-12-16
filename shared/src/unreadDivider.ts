/**
 * «2 mensajes no leídos» on the web (IA link 346, José 15/12; prototype out_o9/v6), with the APK's words
 * (`app/src/chat/useDivisorNoLeidos.tsx` already draws it): where it goes when a chat opens with something unread —
 * before the oldest of the last N messages that are not mine. Taken once, when the chat opens. PURE.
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
  return { beforeId, label: `${counted} ${counted === 1 ? 'mensaje no leído' : 'mensajes no leídos'}` };
}
