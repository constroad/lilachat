/**
 * The bottom bar's tabs. Personal: Chats · Pendientes · Encuestas. In a
 * company space (design `e-07-lista-espacio`, José 21/10): Chats · Directorio ·
 * Menciones. Ajustes left the bar with the One UI redesign (José 15/12): the
 * avatar at the top right (or at the foot of the rail) is its only entry. The
 * prototype's «Llamadas» has no screen in the APK yet, so it is not here.
 */
export type Tab = 'chats' | 'agenda' | 'encuestas' | 'ajustes' | 'directory' | 'mentions';

const OWN_ACCOUNT_TABS: readonly Tab[] = ['chats', 'agenda', 'encuestas'];
const SPACE_TABS: readonly Tab[] = ['chats', 'directory', 'mentions'];

export function tabsFor(inSpace: boolean): readonly Tab[] {
  return inSpace ? SPACE_TABS : OWN_ACCOUNT_TABS;
}

/** Switching between personal and a space, a tab the new bar does not have goes back to Chats; Ajustes exists in both. */
export function tabAfterModeChange(tab: Tab, inSpace: boolean): Tab {
  return tab === 'ajustes' || tabsFor(inSpace).includes(tab) ? tab : 'chats';
}
