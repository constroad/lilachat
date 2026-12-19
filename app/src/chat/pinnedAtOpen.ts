import { fijadosVigentes } from '@lilachat/shared';
import type { FijadoEnLista } from '../api/client';

type ListedChat = { id: string; fijados?: FijadoEnLista[] };

/**
 * The pinned messages a chat paints on its FIRST frame (José 18/12, video of
 * #administracion and #planta): a space channel is not in the personal list,
 * so its band came from the space's list fetched after the slide-in, ~670 ms
 * later, and pushed the open conversation down. The summary the chat was
 * opened from already carries them; otherwise any list on the phone that
 * holds the chat. The server list still refreshes them afterwards. Pure.
 */
export function pinnedAtOpen(chatId: string, fromEntry: FijadoEnLista[] | undefined, lists: readonly (readonly ListedChat[] | null | undefined)[], now: number): FijadoEnLista[] {
  if (fromEntry) return fijadosVigentes(fromEntry, now);
  for (const list of lists) {
    const chat = list?.find((one) => one.id === chatId);
    if (chat) return fijadosVigentes(chat.fijados, now);
  }
  return [];
}
