/**
 * The floating bar of the web on a phone (One UI redesign, José 15/12;
 * before, the APK's four tabs with Ajustes, José 06/11). Ajustes left the
 * bar: the avatar at the top of the list opens it. Personal: Chats · Llamadas ·
 * Pendientes · Encuestas. In a company space: Chats · Llamadas · Directorio ·
 * Menciones. Four, never five.
 */
export type MobileTab = 'chats' | 'calls' | 'agenda' | 'encuestas' | 'directory' | 'mentions';

export const MAX_MOBILE_TABS = 4;
const OWN_ACCOUNT_TABS: readonly MobileTab[] = ['chats', 'calls', 'agenda', 'encuestas'];
const SPACE_TABS: readonly MobileTab[] = ['chats', 'calls', 'directory', 'mentions'];

export const mobileTabsFor = (inSpace: boolean): readonly MobileTab[] => (inSpace ? SPACE_TABS : OWN_ACCOUNT_TABS);

/** What the shell has open: its own overlay (`creando`) and the space's (directory, mentions, threads). */
type OpenOverlays = { creating: { tipo: string; pestana?: string } | null; spaceOverlay: string | null };

/** Which tab the bar lights: the overlay opened from it, or Chats. */
export function activeMobileTab(open: OpenOverlays): MobileTab {
  if (open.creating?.tipo === 'llamadas') return 'calls';
  if (open.creating?.tipo === 'agenda') return open.creating.pestana === 'encuestas' ? 'encuestas' : 'agenda';
  if (open.spaceOverlay === 'directory') return 'directory';
  if (open.spaceOverlay === 'mentions') return 'mentions';
  return 'chats';
}
