import { useState } from 'react';
import { eventChanged, eventCreateBody, eventDraftOf, eventEditBody, eventProblem, type AgendaEvent, type EventFormDraft } from '@lilachat/shared';
import { api } from '../api';
import { resolveTargetChat, usePickedContacts } from './targetChat';

type Params = {
  jwt: string;
  /** Opened from a chat: the event lives there and nobody is asked for. */
  fixedChatId?: string;
  /** With an event of mine the form edits it. */
  editing?: AgendaEvent;
  onDone: (chatId: string) => void;
};

/** What the form of an event holds and does, with the app's rules and the app's bodies (`eventForm`, shared). */
export function useEventFormWeb({ jwt, fixedChatId, editing, onDone }: Params) {
  const [draft, setDraft] = useState<EventFormDraft>(() => eventDraftOf(editing, new Date()));
  const { selected: guests, toggle } = usePickedContacts(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<EventFormDraft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setError('');
  };

  const send = async (): Promise<{ ok: true; chatId: string } | { ok: false; message: string }> => {
    if (editing) {
      const saved = await api(`/agenda/events/${editing.id}`, { method: 'PATCH', jwt, body: eventEditBody(draft) });
      return saved.ok ? { ok: true, chatId: editing.chatId } : saved;
    }
    const target = await resolveTargetChat({ jwt, fixedChatId, guests, groupName: draft.title });
    if (!target.ok) return target;
    const created = await api<{ id: string }>('/agenda/events', { jwt, body: eventCreateBody(draft, target.chatId) });
    return created.ok ? target : created;
  };

  const submit = async () => {
    if (saving) return;
    const problem = eventProblem(draft, new Date());
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    const result = await send();
    setSaving(false);
    if (!result.ok) return setError(result.message);
    onDone(result.chatId);
  };

  const cancelEvent = async () => {
    if (!editing || saving) return;
    setSaving(true);
    const result = await api(`/agenda/events/${editing.id}`, { method: 'DELETE', jwt });
    setSaving(false);
    if (!result.ok) return setError(result.message);
    onDone(editing.chatId);
  };

  return {
    draft,
    change,
    guests,
    toggleGuest: (contact: (typeof guests)[number]) => {
      toggle(contact);
      setError('');
    },
    error,
    saving,
    submit,
    cancelEvent,
    ready: Boolean(draft.title.trim()) && (Boolean(editing ?? fixedChatId) || guests.length > 0),
    changed: eventChanged(draft, editing),
  };
}
