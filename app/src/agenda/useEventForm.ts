import { useState } from 'react';
import { Alert } from '../ui/ask/alert';
import { eventChanged, eventCreateBody, eventDraftOf, eventEditBody, eventProblem, planTargetChat, type Contact, type EventFormDraft } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { createChat } from '../contacts/contactsApi';
import { agendaDelete, agendaPatch, agendaPost, type AgendaEvent } from './agendaApi';

export type EventFormParams = {
  credential: Credential;
  /** Opened from a chat: the event lives there and nothing is asked. */
  fixedChat?: { id: string; name: string };
  /** With an event of mine the form edits it. */
  editando?: AgendaEvent;
  /** My groups: with the same people, the event goes to the one there is (FL10). */
  grupos?: readonly { id: string; memberIds: readonly string[] }[];
  onClose: () => void;
  onCreated: () => void;
};

/** What the form of an event holds and does; the rules are in `eventForm` (shared, the web's too). */
export function useEventForm(params: EventFormParams) {
  const { credential, editando } = params;
  const [draft, setDraft] = useState<EventFormDraft>(() => eventDraftOf(editando, new Date()));
  const [guests, setGuests] = useState<Contact[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<EventFormDraft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setError('');
  };
  const finish = () => {
    params.onCreated();
    params.onClose();
  };

  /** The contacts become the chat where the event lives: the 1:1 there is, or a group with the event's name. */
  const targetChat = async (): Promise<{ ok: true; chatId: string } | { ok: false; message: string }> => {
    const plan = planTargetChat({ fixedChatId: params.fixedChat?.id, inviteeIds: guests.map((guest) => guest.id), groupName: draft.title, yo: credential.userId, grupos: params.grupos });
    if (plan.kind === 'invalid') return { ok: false, message: plan.message };
    if (plan.kind === 'existing') return { ok: true, chatId: plan.chatId };
    const chat = await createChat(credential.jwt, plan.chat);
    return chat.ok ? { ok: true, chatId: chat.data.chatId } : { ok: false, message: chat.message ?? 'No se pudo crear la conversación.' };
  };

  const send = async () => {
    if (editando) return agendaPatch(`/events/${editando.id}`, credential.jwt, eventEditBody(draft));
    const target = await targetChat();
    return target.ok ? agendaPost('/events', credential.jwt, eventCreateBody(draft, target.chatId)) : target;
  };

  const submit = async () => {
    if (saving) return;
    const problem = eventProblem(draft, new Date());
    if (problem) return setError(problem);
    setSaving(true);
    const result = await send();
    setSaving(false);
    if (!result.ok) return setError(result.message ?? 'No se pudo guardar.');
    finish();
  };

  const cancelEvent = () => {
    if (!editando) return;
    const remove = async () => {
      const result = await agendaDelete(`/events/${editando.id}`, credential.jwt);
      if (!result.ok) return setError(result.message ?? 'No se pudo cancelar.');
      finish();
    };
    Alert.alert('Cancelar evento', `«${editando.title}» desaparece de la agenda de todos los invitados.`, [
      { text: 'Volver', style: 'cancel' },
      { text: 'Cancelar evento', style: 'destructive', onPress: () => void remove() },
    ]);
  };

  return {
    draft,
    change,
    guests,
    setGuests: (next: Contact[]) => {
      setGuests(next);
      setError('');
    },
    error,
    saving,
    submit,
    cancelEvent,
    ready: Boolean(draft.title.trim()) && (Boolean(editando ?? params.fixedChat) || guests.length > 0),
    changed: eventChanged(draft, editando),
  };
}
