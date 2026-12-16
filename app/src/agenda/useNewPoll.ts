import { useReducer, useState } from 'react';
import { changePollDraft, emptyPollDraft, isPollReady, isPollStarted, planTargetChat, pollBody, validatePoll, type PollDraftChange } from '@lilachat/shared';
import { createChat } from '../contacts/contactsApi';
import { agendaPost } from './agendaApi';

/**
 * A new poll while it is written. `fixedChatId`: opened from a conversation, that is where it goes;
 * otherwise people are picked, not conversations, and `planTargetChat` finds or makes the chat.
 */
export function useNewPoll(params: { jwt: string; fixedChatId?: string; onCreated: () => void }) {
  const [draft, dispatch] = useReducer(changePollDraft, undefined, emptyPollDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const written = { question: draft.question, options: draft.options.map((option) => option.text) };

  /** Its chat, or why there is none. */
  const targetChat = async (): Promise<{ chatId: string } | { problem: string }> => {
    const plan = planTargetChat({ fixedChatId: params.fixedChatId, inviteeIds: draft.people.map((person) => person.id), groupName: draft.question });
    if (plan.kind === 'invalid') return { problem: plan.message };
    if (plan.kind === 'existing') return { chatId: plan.chatId };
    const chat = await createChat(params.jwt, plan.chat);
    return chat.ok ? { chatId: chat.data.chatId } : { problem: chat.message ?? 'No se pudo crear la conversación.' };
  };
  const send = async (): Promise<string> => {
    const target = await targetChat();
    if ('problem' in target) return target.problem;
    const response = await agendaPost('/polls', params.jwt, pollBody(draft, target.chatId));
    return response.ok ? '' : (response.message ?? 'No se pudo guardar.');
  };
  const submit = async () => {
    if (saving) return;
    setSaving(true);
    const problem = validatePoll(written) ?? (await send());
    setSaving(false);
    setError(problem);
    if (!problem) params.onCreated();
  };

  return {
    draft,
    error,
    saving,
    ready: isPollReady(written),
    started: isPollStarted(written),
    change: (change: PollDraftChange) => {
      dispatch(change);
      setError('');
    },
    submit,
  };
}

export type NewPoll = ReturnType<typeof useNewPoll>;
