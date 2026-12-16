import { APP_CATEGORIES, APP_CATEGORY_LABEL, type AppCategory } from './botManifest.js';
import type { AppChannel, DirectoryApp } from './bots.js';
import { APP_ORIGIN_PATTERN, APP_WEB_URL } from './appHosts.js';

/**
 * The apps directory of a space (design e-24, like Slack's): the chips, the
 * search and the lines of the detail. PURE: the app and the web draw it.
 */
export type DirectoryFilter = 'all' | 'installed' | AppCategory;
type Installation = NonNullable<DirectoryApp['installation']>;

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
/** Lima is UTC-5 all year: the date the person reads is that day there. */
const LIMA_OFFSET_MS = -5 * 60 * 60 * 1000;
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function directoryChips(apps: readonly DirectoryApp[]): { key: DirectoryFilter; label: string }[] {
  const installed = apps.filter((app) => app.installation).length;
  const categories = APP_CATEGORIES.filter((category) => apps.some((app) => app.category === category));
  return [{ key: 'all', label: 'Todas' }, { key: 'installed', label: `Instaladas (${installed})` }, ...categories.map((key) => ({ key, label: APP_CATEGORY_LABEL[key] }))];
}

export function filterDirectory(apps: readonly DirectoryApp[], params: { filter: DirectoryFilter; query: string }): DirectoryApp[] {
  const words = plain(params.query.trim());
  return apps.filter((app) => {
    if (params.filter === 'installed' && !app.installation) return false;
    if (params.filter !== 'all' && params.filter !== 'installed' && app.category !== params.filter) return false;
    if (!words) return true;
    const haystack = plain([app.name, app.description ?? '', app.category ? APP_CATEGORY_LABEL[app.category] : ''].join(' '));
    return haystack.includes(words);
  });
}

/** What an app can and cannot do today, the same for every app (§c and §c-bis of the bots API). */
export const APP_PERMISSIONS = {
  can: ['Publicar en los canales públicos del espacio y en los que la agreguen', 'Responder a quien la menciona, le escribe o usa sus comandos'],
  cannot: ['Leer chats personales', 'Leer canales privados donde no la agregaron'],
} as const;

/** The installed apps nobody here has a 1:1 with yet: the «Apps» section lists them under the chats (design e-23). */
export function installedWithoutChat(apps: readonly DirectoryApp[], chats: readonly { appId?: string }[]): DirectoryApp[] {
  return apps.filter((app) => app.installation && !chats.some((chat) => chat.appId === app.appId));
}

/** «Activa en 3 canales y 12 mensajes directos»; nothing while it is in no chat. */
export function appActivityLine(installation: Pick<Installation, 'channels' | 'directs'>): string {
  const parts = [installation.channels > 0 ? plural(installation.channels, 'canal', 'canales') : '', installation.directs > 0 ? plural(installation.directs, 'mensaje directo', 'mensajes directos') : ''].filter(Boolean);
  return parts.length ? `Activa en ${parts.join(' y ')}` : '';
}

/** «23 oct», read in UTC: the caller has already placed the day there. */
export const dayMonthOf = (day: Date) => `${day.getUTCDate()} ${MONTHS[day.getUTCMonth()]}`;

/** «Instalada por José Zamora · 23 oct». */
export function appInstalledByLine(installation: Pick<Installation, 'installedBy' | 'installedAt'>): string {
  const day = new Date(new Date(installation.installedAt).getTime() + LIMA_OFFSET_MS);
  const date = dayMonthOf(day);
  return installation.installedBy ? `Instalada por ${installation.installedBy} · ${date}` : `Instalada el ${date}`;
}

/**
 * Where agentes sends the person back after installing (José, 23/10, like
 * Slack and Bitbucket: the web only signs in and authorizes). Android opens
 * the app on it (App Link); the web opens the same space and app.
 */
export const appReturnLink = (spaceId: string, clientId: string): string => `${APP_WEB_URL}/s/${spaceId}/apps/${encodeURIComponent(clientId)}`;

/** A regex, not `URL`: React Native's is incomplete. A full address must be Lilachat's; a bare path is the web's own. */
const RETURN_LINK = new RegExp(`^(?:${APP_ORIGIN_PATTERN})?\\/s\\/([0-9a-f]{24})\\/apps\\/([A-Za-z0-9_-]{4,64})(\\/chat|\\/avisos)?(?:[/?#]|$)`, 'i');

/** The 1:1 with an app (pending 49): what a product sends when an answer is only for whoever asked. */
export const appChatLink = (spaceId: string, clientId: string): string => `${appReturnLink(spaceId, clientId)}/chat`;

/** The app's Avisos tab (José, 13/11): a product says «Elegir canal» and the admin routes its topics there. */
export const appNoticesLink = (spaceId: string, clientId: string): string => `${appReturnLink(spaceId, clientId)}/avisos`;

export function appReturnFromLink(url: string | null | undefined): { spaceId: string; clientId: string; chat?: true; notices?: true } | null {
  const match = RETURN_LINK.exec(url ?? '');
  if (!match) return null;
  const end = match[3]?.toLowerCase();
  const tail = end === '/chat' ? { chat: true as const } : end === '/avisos' ? { notices: true as const } : {};
  return { spaceId: match[1]!.toLowerCase(), clientId: match[2]!, ...tail };
}

/**
 * What uninstalling takes away (agentes, 23/10): the app's commands, its ⚡
 * actions and its notices in this space. The person's connected account stays:
 * it belongs to the person, for every app.
 */
export const uninstallWarning = (spaceName: string): string => `Se van sus comandos, sus acciones del ⚡ y sus avisos en ${spaceName}. Tu cuenta conectada sigue igual, y la puedes instalar de nuevo cuando quieras.`;

export type AppDetailTab = 'info' | 'commands' | 'notices' | 'settings';

/**
 * One detail of an app, whichever way it is opened (José, 23/10, pending 99;
 * design c-04): like a WhatsApp chat's detail, by tabs. «Avisos» and «Ajustes»
 * exist only once it is installed in the space.
 */
export function appDetailTabs(installed: boolean): { key: AppDetailTab; label: string }[] {
  const tabs: { key: AppDetailTab; label: string }[] = [{ key: 'info', label: 'Información' }, { key: 'commands', label: 'Comandos' }];
  return installed ? [...tabs, { key: 'notices', label: 'Avisos' }, { key: 'settings', label: 'Ajustes' }] : tabs;
}

/** Over «En qué canales está» (design c-05). */
export function activeChannelsLine(channels: readonly Pick<AppChannel, 'inChannel'>[]): string {
  const active = channels.filter((channel) => channel.inChannel).length;
  if (active === 0) return 'En ningún canal';
  return active === 1 ? '1 activo' : `${active} activos`;
}
