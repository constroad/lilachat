import { useEffect, useState } from 'react';
import { planTargetChat, type Contact, type ContactGroup } from '@lilachat/shared';
import { api } from '../api';

/**
 * What everything created from the web shares: the contacts, the picked ones and the chat it goes to
 * (`planTargetChat`). From the list's menu people pick CONTACTS and the chat comes by itself; from inside
 * a chat (its «+») the chat is already decided and nothing is asked.
 */
export type TargetChat = { id: string; name?: string | null };

/** The contacts, asked once each time the window opens. */
export function useContacts(jwt: string, active: boolean) {
  const [groups, setGroups] = useState<ContactGroup[] | null>(null);

  useEffect(() => {
    if (!active) return undefined;
    let current = true;
    void (async () => {
      const response = await api<{ groups: ContactGroup[] }>('/contacts', { jwt });
      if (current) setGroups(response.ok ? response.data.groups : []);
    })();
    return () => {
      current = false;
    };
  }, [jwt, active]);

  return groups;
}

export function usePickedContacts(multiple: boolean) {
  const [selected, setSelected] = useState<Contact[]>([]);
  const toggle = (contact: Contact) =>
    setSelected((before) => {
      if (before.some((one) => one.id === contact.id)) return before.filter((one) => one.id !== contact.id);
      return multiple ? [...before, contact] : [contact];
    });
  return { selected, toggle };
}

/** Creates the chat that is missing and answers its id, or why it could not. */
export async function resolveTargetChat(params: { jwt: string; fixedChatId?: string | null; guests: Contact[]; groupName: string }): Promise<{ ok: true; chatId: string } | { ok: false; message: string }> {
  const plan = planTargetChat({ fixedChatId: params.fixedChatId, inviteeIds: params.guests.map((contact) => contact.id), groupName: params.groupName });
  if (plan.kind === 'invalid') return { ok: false, message: plan.message };
  if (plan.kind === 'existing') return { ok: true, chatId: plan.chatId };
  const created = await api<{ chatId: string }>('/chats', { jwt: params.jwt, body: plan.chat });
  return created.ok ? { ok: true, chatId: created.data.chatId } : { ok: false, message: created.message };
}
