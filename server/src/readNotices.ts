import { Types } from 'mongoose';
import { nativeNoticeIdOf, noticeIdsToAsk, unreadCount } from '@lilachat/shared';
import { ChatModel, ReceiptModel } from './chatModels.js';

/**
 * Which of the native notices on my phone belong to chats I already read
 * (José 15/12: the launcher said 25 unread and it was not true).
 *
 * The phone only clears a chat's notice when it is opened there, or when the
 * app is alive and its socket hears the read receipt. A chat read on the web
 * (or another phone) while the app slept kept its notice, its stored lines
 * and its count on the launcher badge. On coming back to the app it sends the
 * ids of the notices it shows; the answer names the chats with nothing unread.
 */
export async function readChatsAmongNotices(userId: Types.ObjectId, ids: readonly unknown[]): Promise<string[]> {
  const wanted = new Set(noticeIdsToAsk(ids));
  if (wanted.size === 0) return [];
  const chats = await ChatModel.find({ 'members.userId': userId }).select('lastSeq lastMainSeq').lean<{ _id: Types.ObjectId; lastSeq?: number; lastMainSeq?: number }[]>();
  const shown = chats.filter((chat) => wanted.has(nativeNoticeIdOf(String(chat._id))));
  if (shown.length === 0) return [];
  const receipts = await ReceiptModel.find({ userId, chatId: { $in: shown.map((chat) => chat._id) } }).select('chatId readSeq').lean();
  const readSeqOf = new Map(receipts.map((receipt) => [String(receipt.chatId), receipt.readSeq ?? 0]));
  // The same count as the list's (only what the main chat shows): a notice the list calls read goes.
  return shown
    .filter((chat) => unreadCount({ lastSeq: chat.lastMainSeq ?? chat.lastSeq ?? 0, readSeq: readSeqOf.get(String(chat._id)) ?? 0 }) === 0)
    .map((chat) => String(chat._id));
}
