import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { Socket } from 'socket.io-client';
import { readChatsAmongNotices } from '../api/client';
import { reportarError } from '../ui/reportarError';
import { nativeNoticeIds, summaryShown } from './noticeReconcile';
import type { AcuseEnVivo } from '@lilachat/shared';
import { clearChatNotices, settleNoticeSummary } from './avisoLocal';
import { guardarMensajes } from './mensajesGuardados';
import { chatReadByMe } from './readElsewhere';
import type { ServerMessage } from './socketClient';
import type { ChatMessage } from './useChat';


/**
 * What keeps the phone's notices in step with the chats (José 16/11), for the whole session:
 *  - every message that arrives is kept on the phone, open chat or not, as Telegram does, so
 *    tapping its notice paints it at once instead of waiting for the network;
 *  - a chat I read on the web or another phone takes its notices off this one;
 *  - coming back to the app (and on every reconnect) the notices on screen are checked against
 *    the server, so a chat read elsewhere while the app slept loses its notice and its count on
 *    the launcher badge (José 15/12: «25 sin leer» that were not).
 */
export function listenForNoticeSync(socket: Socket, me: string, jwtOf: () => string): () => void {
  const keepArrived = (message: ServerMessage) => void guardarMensajes(message.chatId, [message as ChatMessage]);
  const clearRead = (receipt: AcuseEnVivo) => {
    const read = chatReadByMe(receipt, me);
    if (read) void clearChatNotices(read);
  };
  const reconcile = () => void reconcileNotices(jwtOf());
  socket.on('msg.new', keepArrived);
  socket.on('receipt', clearRead);
  socket.on('connect', reconcile);
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') reconcile();
  });
  reconcile();
  return () => {
    socket.off('msg.new', keepArrived);
    socket.off('receipt', clearRead);
    socket.off('connect', reconcile);
    appState.remove();
  };
}

let reconciling = false;

/** The native notices on screen of chats already read go; a summary left alone is rebuilt. Never throws. */
export async function reconcileNotices(jwt: string): Promise<void> {
  if (reconciling) return;
  reconciling = true;
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    const ids = nativeNoticeIds(shown);
    if (ids.length > 0) {
      const result = await readChatsAmongNotices(jwt, ids);
      if (result.ok) await Promise.all(result.data.chatIds.map((chatId) => clearChatNotices(chatId)));
    } else if (summaryShown(shown)) {
      settleNoticeSummary();
    }
  } catch (error) {
    reportarError('reconcileNotices', error);
  } finally {
    reconciling = false;
  }
}
