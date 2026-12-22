import { ENLACE_DE_DESCARGA } from './invitacion.js';
import { normalizeJoinCode } from './workspaces.js';
import { compareNames } from './compareText.js';
import { APP_ORIGIN_PATTERN, APP_WEB_URL } from './appHosts.js';
import { unreadOnTop, unreadThenRecent } from './chatOrder.js';

/**
 * The chats of a company space by sections, like Slack (designs `s-03` and
 * `e1-07`): channels, groups, direct messages and apps (`e-23`). Channels go by name
 * (#general first), the rest by their last activity. Every section shows,
 * even empty (channels keep their «Agregar canal»), except groups: a space
 * creates channels, not groups (pending 109, José 28/10), so it only lists
 * the ones made before. In every section what has something unread goes
 * first (José 22/12: he scrolled to find it). PURE.
 */
export type SpaceSectionKey = 'channels' | 'groups' | 'directs' | 'apps' | `shared:${string}`;
type SpaceChat = { id?: string; kind: 'direct' | 'group' | 'notas'; name?: string; unread?: number; markedUnread?: boolean | undefined; channel?: { visibility: string } | null; lastAt?: string; appId?: string; sharedFrom?: { workspaceId: string; name: string; logoUrl?: string } | null };
/** `space`: the owner of the channels of a `shared:<id>` section, for its name and logo (José 11/11). */
export type SpaceSection<T> = { key: SpaceSectionKey; title: string; chats: T[]; space?: { id: string; name: string; logoUrl?: string } };

const byChannelName = (a: SpaceChat, b: SpaceChat) => {
  const unread = unreadOnTop(a, b);
  if (unread) return unread;
  if (a.name === 'general') return -1;
  if (b.name === 'general') return 1;
  return compareNames(a.name ?? '', b.name ?? '');
};

export function spaceSections<T extends SpaceChat>(all: readonly T[], ownLila?: string | null): SpaceSection<T>[] {
  const groups = all.filter((chat) => chat.kind === 'group' && !chat.channel).sort(unreadThenRecent);
  // One's own chat with Lila is a row of «Apps», first there (José 18/12: pinned on top it confused people).
  const ownFirst = (a: T, b: T) => Number(b.id === ownLila) - Number(a.id === ownLila) || unreadThenRecent(a, b);
  return [
    { key: 'channels', title: 'Canales', chats: all.filter((chat) => chat.channel && !chat.sharedFrom).sort(byChannelName) },
    ...sharedSections(all),
    ...(groups.length ? [{ key: 'groups' as const, title: 'Grupos', chats: groups }] : []),
    { key: 'directs', title: 'Mensajes directos', chats: all.filter((chat) => chat.kind === 'direct' && !chat.appId).sort(unreadThenRecent) },
    // The 1:1s with apps, like Slack's «Apps» (design e-23): the list adds the installed apps not talked to yet.
    { key: 'apps', title: 'Apps', chats: all.filter((chat) => chat.kind === 'direct' && chat.appId).sort(ownFirst) },
  ];
}

/** Channels of other spaces (José 11/11, like Slack Connect): one section per owner space, named after it, by space name and then channel name. */
function sharedSections<T extends SpaceChat>(chats: readonly T[]): SpaceSection<T>[] {
  const bySpace = new Map<string, { space: NonNullable<SpaceChat['sharedFrom']>; chats: T[] }>();
  for (const chat of chats) {
    if (!chat.sharedFrom) continue;
    const entry = bySpace.get(chat.sharedFrom.workspaceId) ?? { space: chat.sharedFrom, chats: [] };
    entry.chats.push(chat);
    bySpace.set(chat.sharedFrom.workspaceId, entry);
  }
  return [...bySpace.values()]
    .sort((a, b) => compareNames(a.space.name, b.space.name))
    .map(({ space, chats: inSpace }) => ({
      key: `shared:${space.workspaceId}` as const,
      title: space.name,
      chats: inSpace.sort(byChannelName),
      space: { id: space.workspaceId, name: space.name, ...(space.logoUrl ? { logoUrl: space.logoUrl } : {}) },
    }));
}

/** The square logo of a space without its own picture: the initials of its first two words, or its first two letters. */
export function spaceInitials(name: string): string {
  // A «word» without a letter or a digit is a separator («Dali · Constroad»): it has no initial.
  const words = name.trim().split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  if (words.length === 0) return '?';
  const letters = words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : words[0]!.slice(0, 2);
  return letters.toUpperCase();
}

const joinStep = (code: string) => `Toca el nombre de arriba en Chats › «Unirme con un código» y escribe: ${code}`;

/** The invitation to a space sent by WhatsApp (design `e1-05-invitar`): which space, where to get the app, how to get in, and the code. */
const JOIN_LINK = new RegExp(`^${APP_ORIGIN_PATTERN}\\/unirse\\/([^/?#]+)`, 'i');

/**
 * The invitation's own link (pending 47, José 22/10: like WhatsApp or
 * YouTube, it should open the app when it is installed). Android opens the app
 * on it (App Links, `assetlinks.json`); without the app, the web joins too.
 */
export const spaceJoinLink = (code: string): string => `${APP_WEB_URL}/unirse/${encodeURIComponent(code)}`;

/** The code of a join link, or `null` for any other address. A regex, not `URL`: React Native's is incomplete. */
export function joinCodeFromLink(url: string | null | undefined): string | null {
  const match = JOIN_LINK.exec(url ?? '');
  return match ? normalizeJoinCode(decodeURIComponent(match[1]!)) : null;
}

/** Where to get Lilachat, by device (José 12/11: the APK is Android only; an iPhone installs the web from Safari). */
const deviceSteps = (): string[] => [
  `En Android: ${ENLACE_DE_DESCARGA}`,
  `En iPhone: abre ${APP_WEB_URL} en Safari y toca Compartir › «Agregar a inicio».`,
];

export function spaceInviteMessage(params: { spaceName: string; code: string }): string {
  return [
    `Te invito al espacio de ${params.spaceName} en Obrix. Entra con este enlace: ${spaceJoinLink(params.code)}`,
    '',
    'Si todavía no tienes Obrix:',
    ...deviceSteps(),
    `Entra con tu número. ${joinStep(params.code)}`,
  ].join('\n');
}

/** What the server answers to an email invitation (José 12/11: Lilachat sends the email through constroad-auth). */
export type SpaceEmailInvite = { id: string; email: string; status: 'active' | 'invited'; emailSent?: boolean; emailError?: string };

/** Under «Invitar por correo»: nobody writes the email, Lilachat sends it. */
export const EMAIL_INVITE_HINT = 'Obrix le envía un correo con el enlace: entra con ese correo y toca «Unirme».';

/** The pill next to an invited email: in the space, the email on its way, or the email still to send. */
export function emailInviteBadge(invite: Pick<SpaceEmailInvite, 'status' | 'emailSent'>): { label: string; tone: 'ok' | 'info' | 'warn' } {
  if (invite.status === 'active') return { label: 'AGREGADO', tone: 'ok' };
  return invite.emailSent ? { label: 'CORREO ENVIADO', tone: 'info' } : { label: 'SIN ENVIAR', tone: 'warn' };
}

export type ChannelFilter = 'all' | 'public' | 'private';
const folded = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Exploring channels (design `e2-15`): the tab's channels matching the search (name or description), and each tab's count. */
export function filterChannels<T extends { name: string; descripcion?: string; visibility: 'public' | 'private' }>(channels: readonly T[], params: { query: string; visibility: ChannelFilter }): { channels: T[]; counts: Record<ChannelFilter, number> } {
  const query = folded(params.query.trim());
  const matching = query ? channels.filter((channel) => folded(`${channel.name} ${channel.descripcion ?? ''}`).includes(query)) : [...channels];
  return {
    channels: params.visibility === 'all' ? matching : matching.filter((channel) => channel.visibility === params.visibility),
    counts: { all: matching.length, public: matching.filter((one) => one.visibility === 'public').length, private: matching.filter((one) => one.visibility === 'private').length },
  };
}

/** What a company does, offered when creating a space and shown under its name. */
export const SPACE_RUBROS = ['Construcción', 'Transporte', 'Maquinaria', 'Planta y producción', 'Comercio', 'Servicios', 'Otro'] as const;

/** «1 miembro», «48 miembros». */
export const membersLabel = (members: number) => `${members} ${members === 1 ? 'miembro' : 'miembros'}`;

/** The line under a space's name: «Construcción · 48 miembros» (switcher, preview), or members first (the space's header). */
export function spaceSubtitle(space: { rubro?: string; members: number }, options: { membersFirst?: boolean } = {}): string {
  const parts = [space.rubro, membersLabel(space.members)].filter(Boolean);
  return (options.membersFirst ? parts.reverse() : parts).join(' · ');
}

/** The spaces in the web's rail: active or waiting for approval, never one without access. Empty = no rail. */
export function railSpaces<T extends { status: string }>(spaces: readonly T[] | null): T[] {
  return (spaces ?? []).filter((space) => space.status === 'active' || space.status === 'pending');
}

/**
 * The badge of the space I am in, live from its list (pending 108, José 28/10:
 * reading a chat there cleared its row but the rail kept the space's count
 * until the next reload). Other spaces keep the server's count. Same array
 * when nothing changes.
 */
export function withLiveUnread<S extends { id: string; unreadChats?: number }>(spaces: S[] | null, currentId: string | null, chats: readonly { unread: number }[] | null): S[] | null {
  if (!spaces || !currentId || !chats) return spaces;
  const live = chats.filter((chat) => chat.unread > 0).length;
  const index = spaces.findIndex((space) => space.id === currentId);
  if (index === -1 || spaces[index]!.unreadChats === live) return spaces;
  return spaces.map((space, position) => (position === index ? { ...space, unreadChats: live } : space));
}

/** The chats of a space without the archived ones, or only those when «Archivados» is open; and how many are archived. */
export function splitArchived<T extends { archived?: boolean }>(chats: readonly T[], openArchived: boolean): { shown: T[]; archived: number } {
  const archived = chats.filter((chat) => chat.archived === true);
  return { shown: openArchived ? archived : chats.filter((chat) => chat.archived !== true), archived: archived.length };
}

/** Requests to come in that wait for ME in a space: none for who does not approve them. */
export function requestsFor(space: { role?: string; status?: string; pendingRequests?: number }): number {
  const admin = space.role === 'owner' || space.role === 'admin';
  return admin && (space.status ?? 'active') === 'active' ? space.pendingRequests ?? 0 : 0;
}

/** The tag of the notice «Ana quiere unirse»: one per space on each device (`web/public/sw.js` writes the same). */
export const requestsNoticeTag = (spaceId: string) => `solicitud:${spaceId}`;

/** «1 solicitud», «3 solicitudes». */
export const requestsLabel = (requests: number) => `${requests} ${requests === 1 ? 'solicitud' : 'solicitudes'}`;

/**
 * Chats with something new OUTSIDE what I am looking at (José, 22/10): in
 * personal, every space I am active in; inside a space, personal plus the
 * other spaces. The header shows it so a message elsewhere is not missed.
 * A request to come in of another space counts too (José 16/12).
 */
export function unreadElsewhere(params: { spaces: readonly { id: string; status: string; unreadChats?: number; role?: string; pendingRequests?: number }[] | null; currentId: string | null; personalUnread: number }): number {
  const spaces = (params.spaces ?? []).filter((space) => space.status === 'active' && space.id !== params.currentId);
  const inSpaces = spaces.reduce((total, space) => total + (space.unreadChats ?? 0) + requestsFor(space), 0);
  return inSpaces + (params.currentId ? params.personalUnread : 0);
}

export type SpaceSettingsRow = { key: 'settings' | 'members' | 'channels' | 'apps' | 'invite' | 'media'; title: string; /** At the right, before the arrow. */ value?: string; /** Under the title: only what asks for attention. */ detail?: string };

/**
 * The space's page in «Ajustes» (José 16/12, option B of `out_o9/v7`; until then these
 * rows opened the tab, 24/10): what each one can do there, with its value at the right.
 * Settings only for owners and admins; inviting only with a code.
 */
export function spaceSettingsRows(space: { role: string; members: number; pendingRequests?: number; joinCode?: string }, apps: readonly string[]): SpaceSettingsRow[] {
  const admin = space.role === 'owner' || space.role === 'admin';
  const requests = requestsFor(space);
  return [
    ...(admin ? [{ key: 'settings' as const, title: 'Ajustes del espacio' }] : []),
    { key: 'members', title: admin ? 'Miembros y roles' : 'Miembros', value: String(space.members), ...(requests ? { detail: requestsLabel(requests) } : {}) },
    { key: 'channels', title: 'Canales' },
    { key: 'apps', title: 'Apps', value: apps.length ? String(apps.length) : 'Ninguna' },
    ...(space.joinCode ? [{ key: 'invite' as const, title: 'Invitar al espacio', value: space.joinCode }] : []),
    { key: 'media', title: 'Medios del espacio' },
  ];
}

export type SpaceShortcut = { key: 'members' | 'channels' | 'apps' | 'invite'; title: string };

/** The shortcuts on the space's card in «Ajustes»: four, or three without a code to invite with. */
export function spaceShortcuts(space: { joinCode?: string }): SpaceShortcut[] {
  return [
    { key: 'members', title: 'Miembros' },
    { key: 'channels', title: 'Canales' },
    { key: 'apps', title: 'Apps' },
    ...(space.joinCode ? [{ key: 'invite' as const, title: 'Invitar' }] : []),
  ];
}

/** Under the space's name on that card: «Dueño · 48 miembros»; a member has no role to say. */
export function spaceCardLine(space: { role: string; members: number }): string {
  const role = space.role === 'owner' ? 'Dueño' : space.role === 'admin' ? 'Admin' : null;
  return [role, membersLabel(space.members)].filter(Boolean).join(' · ');
}
