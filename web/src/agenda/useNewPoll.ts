import { useReducer, useState } from 'react';
import { changePollDraft, emptyPollDraft, isPollReady, isPollStarted, pollBody, validatePoll, type PollDraftChange } from '@lilachat/shared';
import { api } from '../api';
import { resolveTargetChat } from './targetChat';

/** A new poll while it is written, checked as the server does and sent with the body the app sends. */
export function useNewPoll(params: { jwt: string; fixedChatId?: string; onCreated: (chatId: string) => void }) {
  const { jwt, fixedChatId } = params;
  const [draft, dispatch] = useReducer(changePollDraft, undefined, emptyPollDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const written = { question: draft.question, options: draft.options.map((option) => option.text) };

  const submit = async () => {
    const invalid = validatePoll(written);
    if (saving || invalid) return setError(invalid ?? '');
    setSaving(true);
    const target = await resolveTargetChat({ jwt, fixedChatId, guests: [...draft.people], groupName: draft.question });
    const response = target.ok ? await api<{ id: string }>('/agenda/polls', { jwt, body: pollBody(draft, target.chatId) }) : target;
    setSaving(false);
    setError(response.ok ? '' : response.message);
    if (target.ok && response.ok) params.onCreated(target.chatId);
  };
  const change = (next: PollDraftChange) => {
    dispatch(next);
    setError('');
  };
  return { draft, error, saving, ready: isPollReady(written), started: isPollStarted(written), change, submit };
}

export type NewPoll = ReturnType<typeof useNewPoll>;
