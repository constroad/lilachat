/**
 * The bottom bar's tabs (José 16/12, prototype `out_o9/v5`). Personal: Chats ·
 * Llamadas · Pendientes · Encuestas. In a company space: Chats · Llamadas ·
 * Directorio; «Menciones» is the half card on top of its list. Ajustes left
 * the bar on 15/12: the avatar at the top right (or at the foot of the rail)
 * is its only entry.
 */
export type Tab = 'chats' | 'calls' | 'agenda' | 'encuestas' | 'ajustes' | 'directory' | 'mentions';
export type BarPlace = 'personal' | 'space' | 'prospects';

const TABS: Readonly<Record<BarPlace, readonly Tab[]>> = {
  personal: ['chats', 'calls', 'agenda', 'encuestas'],
  space: ['chats', 'calls', 'directory'],
  // Dali's list has no «Menciones» card: without the tab nothing would lead there.
  prospects: ['chats', 'calls', 'directory', 'mentions'],
};

export function barPlaceOf(space: { prospects?: boolean } | null): BarPlace {
  if (!space) return 'personal';
  return space.prospects ? 'prospects' : 'space';
}

export function tabsFor(place: BarPlace): readonly Tab[] {
  return TABS[place];
}

/** Switching between personal and a space, a tab the new bar does not have goes back to Chats; Ajustes exists in all. `asked` is
 * the tab a notice just opened: at a cold start the app goes from personal to its remembered space right after, and that
 * change sent the Agenda back to Chats (emulator 16/12, six in six). */
export function tabAfterModeChange(tab: Tab, place: BarPlace, asked?: Tab | null): Tab {
  return tab === 'ajustes' || tab === asked || tabsFor(place).includes(tab) ? tab : 'chats';
}
