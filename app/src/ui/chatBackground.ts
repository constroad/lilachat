import { DEFAULT_CHAT_BACKGROUND, isChatBackgroundId, resolveChatBackground } from '@lilachat/shared';
import { readChatBackground, saveChatBackground } from '../api/client';
import { createPrefStore } from './prefStore';

/**
 * «Fondo del chat» (José 15/12): the person's choice lives on the server (`/api/me/chat-background`), the same on
 * the APK and the web; the phone remembers the last one so a chat opens with it before the server answers.
 */
export const chatBackgroundStore = createPrefStore<string>('lilachat.pref.chatBackground', (stored) => resolveChatBackground(stored).id, DEFAULT_CHAT_BACKGROUND);

export const useChatBackground = chatBackgroundStore.use;

/** Bumped by every choice: a server answer asked before it is older than the choice and is dropped. */
let choiceCount = 0;

/** Brings the server's choice (at start and when the app comes back); without signal the remembered one stays. */
export async function syncChatBackground(jwt: string): Promise<void> {
  const asked = choiceCount;
  await chatBackgroundStore.ready();
  const response = await readChatBackground(jwt);
  if (!response.ok || asked !== choiceCount) return;
  const id = resolveChatBackground(response.data.id).id;
  if (id !== chatBackgroundStore.get()) chatBackgroundStore.set(id);
}

/** Applies at once and saves it; refused, it goes back, unless a newer choice already replaced it. */
export async function chooseChatBackground(jwt: string, id: string): Promise<boolean> {
  if (!isChatBackgroundId(id)) return false;
  const previous = chatBackgroundStore.get();
  choiceCount += 1;
  chatBackgroundStore.set(id);
  const response = await saveChatBackground(jwt, id);
  if (response.ok) return true;
  if (chatBackgroundStore.get() === id) chatBackgroundStore.set(previous);
  return false;
}
