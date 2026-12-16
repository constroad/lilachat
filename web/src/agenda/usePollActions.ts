import { useState } from 'react';
import { applyVote, type AgendaPoll } from '@lilachat/shared';
import { api, type ApiResult } from '../api';

type Answer = { poll?: AgendaPoll };

/**
 * Voting, closing and deleting a poll, in «Encuestas» and in its card of the chat, as the app's
 * `useAccionesDeEncuesta`. `replace` leaves the poll as it ended (`null`: deleted); `reload` is for an
 * old server that answers without the poll.
 */
export function usePollActions(params: { jwt: string; me: string; replace: (id: string, next: AgendaPoll | null) => void; reload: () => void }) {
  const { jwt, me, replace, reload } = params;
  /** The poll with a request on its way: it takes no other. */
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const say = (id: string, message: string) => setErrors((before) => ({ ...before, [id]: message }));

  const request = async <T extends object>(poll: AgendaPoll, sent: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> => {
    setBusy(poll.id);
    say(poll.id, '');
    const response = await sent();
    setBusy(null);
    if (!response.ok) say(poll.id, response.message);
    return response;
  };
  const settle = (id: string, answer: Answer) => (answer.poll ? replace(id, answer.poll) : reload());

  /** The vote shows at once; if the server does not take it, it goes back and says why. */
  const vote = async (poll: AgendaPoll, optionIndex: number) => {
    if (busy) return;
    const local = applyVote({ poll: { ...poll, closedAt: poll.closedAt ? new Date(poll.closedAt) : null }, optionIndex, userId: me });
    if (!local.ok) return say(poll.id, local.reason);
    replace(poll.id, { ...poll, options: local.options });
    const response = await request(poll, () => api<Answer>(`/agenda/polls/${poll.id}/vote`, { jwt, body: { optionIndex } }));
    if (response.ok) settle(poll.id, response.data);
    else replace(poll.id, poll);
  };
  const close = async (poll: AgendaPoll) => {
    const response = await request(poll, () => api<Answer>(`/agenda/polls/${poll.id}/close`, { jwt, body: {} }));
    if (response.ok) settle(poll.id, response.data);
  };
  const remove = async (poll: AgendaPoll) => {
    const response = await request(poll, () => api<{ ok: true }>(`/agenda/polls/${poll.id}`, { method: 'DELETE', jwt }));
    if (response.ok) replace(poll.id, null);
  };

  return { busy, errors, vote, close, remove };
}

export type PollActions = ReturnType<typeof usePollActions>;
