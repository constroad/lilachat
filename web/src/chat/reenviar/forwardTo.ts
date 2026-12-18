import { buildForwardOutboxItem } from '@lilachat/shared';
import { api } from '../../api';
import { queueOutbox } from '../../local/queueDoor';
import type { AccionesDeSync } from '../useAccionesSobreMensajes';
import type { MensajeEnPantalla } from '../types';
import { NEW_SELF_TARGET } from './forwardTargetGroups';

/**
 * Forward to each target (20/10; several messages 14/12): a «Tú» that does not
 * exist is created first; every message goes by reference, oldest first, so
 * the server copies it whole and marks it «Reenviado»; the added note goes
 * last. Returns the reason when something failed.
 */
export async function forwardTo(params: { jwt: string; targets: readonly string[]; originals: readonly MensajeEnPantalla[]; note: string; sync: AccionesDeSync }): Promise<string | null> {
  for (const target of params.targets) {
    const chatId = await resolveTarget(target, params.jwt);
    if (!chatId.ok) return chatId.reason;
    for (const original of params.originals) {
      // Through the send queue like a text (José 18/12): without signal it waits with its clock.
      const queued = await queueOutbox(buildForwardOutboxItem({ chatId: chatId.id, clientKey: crypto.randomUUID(), from: original.chatId, seq: original.seq }));
      if (!queued) return 'Todavía se está abriendo el chat. Inténtalo de nuevo.';
    }
    if (params.note) await params.sync.enviarTexto(chatId.id, params.note);
  }
  return null;
}

async function resolveTarget(target: string, jwt: string): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  if (target !== NEW_SELF_TARGET) return { ok: true, id: target };
  const created = await api<{ chatId: string }>('/chats', { jwt, body: { kind: 'yo' } });
  return created.ok ? { ok: true, id: created.data.chatId } : { ok: false, reason: created.message };
}

/** «Reenviado», or how many messages to how many chats. */
export function forwardedNotice(messages: number, targets: number): string {
  const what = messages === 1 ? 'Reenviado' : `${messages} mensajes reenviados`;
  return targets === 1 ? what : `${what} a ${targets} chats`;
}
