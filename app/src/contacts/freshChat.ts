import type { ChatSummary } from '../api/client';

/**
 * A chat made a moment ago, with what the conversation needs until the list
 * brings it: its NAME (or the header says «Conversación»), its lock and its
 * members (without them a 1:1 was treated as a group).
 */
export type NewChat = Pick<ChatSummary, 'id' | 'kind' | 'name' | 'encrypted' | 'memberIds' | 'avatarUrl' | 'debtId'>;

export const freshChat = (chat: NewChat): ChatSummary => ({ ...chat, lastSeq: 0, unread: 0, lastMessage: null, othersReadSeq: 0, othersDeliveredSeq: 0 });
