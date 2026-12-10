import { DEBT_DELETE_WARNING } from '@lilachat/shared';
import type { ChatSummary } from '../api/client';

/** «Eliminar chat» asks first, and says what goes away: a debt, my own notes or a conversation with someone. */
export function deleteChatsPrompt(chats: readonly Pick<ChatSummary, 'kind' | 'debtId'>[]): { title: string; message: string } {
  const debts = chats.filter((chat) => chat.debtId).length;
  if (chats.length === 1 && debts) return { title: '¿Eliminar esta deuda?', message: DEBT_DELETE_WARNING };
  const withPeople = chats.some((chat) => chat.kind !== 'notas');
  return {
    title: chats.length === 1 ? '¿Eliminar este chat?' : `¿Eliminar ${chats.length} chats?`,
    message: [
      withPeople ? 'Se borran los mensajes de este teléfono. La otra persona los sigue teniendo.' : 'Se borra lo que guardaste. No se puede deshacer.',
      ...(debts ? ['Las deudas elegidas se borran con sus pagos y su recordatorio.'] : []),
    ].join(' '),
  };
}
