import type { CategoryFilter, CategoryView, LinkCard, LinkNoteItem, LinkPlatform } from './linkNotes.js';

/**
 * The «Enlaces» page of a chat with categories (José 16/12, prototype
 * out_o9/v8, option B): what the web and the APK both draw. A clean chat, an
 * icon of bookmarks in its header and a page with the links in grouped lists.
 * A pure module: it touches neither the DOM nor the phone.
 */
const PLATFORM_NAME: Record<LinkPlatform, string> = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', web: 'Web' };
const MOVING_FORMATS = new Set<LinkCard['format']>(['reel', 'video', 'short']);
/** In «Todos» each category shows its newest few and «Ver todos». */
export const LINKS_PER_GROUP = 3;

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

const bareUrlOf = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** What the post says, which is what a person looks for; or why there is nothing to say. */
export function linkTitleOf(link: LinkCard): string {
  if (link.status === 'unreadable') return `${link.platform === 'web' ? siteOf(link.url) : PLATFORM_NAME[link.platform]} no deja ver este enlace`;
  if (link.commentBait) return `Solo pide comentar ${link.commentBait}, no trae contenido`;
  if (link.text?.trim()) return link.text.trim();
  return link.status === 'pending' ? 'Obrix lo está leyendo…' : bareUrlOf(link.url);
}

/** «Instagram · estudio.motor»: its network and who posted it (a web page without author, its site). */
export function linkMetaOf(link: LinkCard): string {
  const who = link.author?.trim() || (link.platform === 'web' ? siteOf(link.url) : '');
  return [PLATFORM_NAME[link.platform], who].filter(Boolean).join(' · ');
}

/** The second line in the page's lists: one that could not be read says where to try again. */
export const linkRowMetaOf = (link: LinkCard): string => (link.status === 'unreadable' ? 'Toca ⋮ para reintentar' : linkMetaOf(link));

/** A reel or a video: its cover carries the play. */
export const linkPlays = (link: Pick<LinkCard, 'status' | 'format'>): boolean => link.status !== 'unreadable' && MOVING_FORMATS.has(link.format);

/** «11 guardados en IA links», «5 guardados con Wilson»; nothing while there is none. */
export function savedLinksLine(count: number, chat: { kind: 'direct' | 'group' | 'notas'; name: string }): string {
  if (count < 1) return '';
  const saved = count === 1 ? '1 guardado' : `${count} guardados`;
  const name = chat.name.replace(/^#\s*/, '');
  if (chat.kind === 'notas' && name === 'Tú') return `${saved} en tu chat`;
  return `${saved} ${chat.kind === 'direct' ? 'con' : 'en'} ${name}`;
}

/** The header's icon, two stacked bookmarks (the prototype's `bookmarks`): stroked paths on a 24 grid, lucide has only one. */
export const BOOKMARKS_ICON_PATHS = ['M5 9a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v12l-5-2.5L5 21z', 'M9 3h8a2 2 0 0 1 2 2v12.5'] as const;

export type LinkChip = { id: CategoryFilter; name: string; count: number };

/** The chips, as the Chats filters: «Todos», each category, «Sin categoría» and, when there is something, «Por revisar». */
export function linkPageChips(view: CategoryView): LinkChip[] {
  return view.review > 0 ? [...view.chips, { id: 'review', name: 'Por revisar', count: view.review }] : [...view.chips];
}

export type LinkGroup = { id: string; name: string; count: number; items: LinkNoteItem[]; /** It shows only its newest: «Ver todos» opens it. */ more: boolean };

/** The grouped lists: the newest three of each category in «Todos», all of them in one category or in a search. */
export function linkGroupsOf(view: CategoryView, options: { only: CategoryFilter; query: string }): LinkGroup[] {
  const preview = options.only === 'all' && !options.query.trim();
  return view.sections.map((section) => {
    const items = preview ? section.items.slice(0, LINKS_PER_GROUP) : section.items;
    return { id: section.id, name: section.name, count: section.count, items, more: items.length < section.count };
  });
}

/**
 * The ring around the bookmarks icon (José 16/12): a help for whoever has not
 * found the page yet, not an ornament. Per person on a device, not per chat:
 * three times at most, and never again once they tap the icon.
 */
export type LinksHint = { shown: number; opened: boolean };
export const LINKS_HINT_MAX = 3;
export const NO_LINKS_HINT: LinksHint = { shown: 0, opened: false };
/** Where each person's is kept on a device. */
export const linksHintKey = (userId: string): string => `lilachat.linksHint.${userId}`;

export const showsLinksHint = (hint: LinksHint, chat: { links: number; reducedMotion: boolean }): boolean => !hint.opened && hint.shown < LINKS_HINT_MAX && chat.links > 0 && !chat.reducedMotion;
export const linksHintShown = (hint: LinksHint): LinksHint => ({ ...hint, shown: hint.shown + 1 });
export const linksHintOpened = (hint: LinksHint): LinksHint => ({ ...hint, opened: true });
export const serializeLinksHint = (hint: LinksHint): string => JSON.stringify(hint);

export function parseLinksHint(stored: string | null): LinksHint {
  if (!stored) return NO_LINKS_HINT;
  try {
    const value = JSON.parse(stored) as Partial<LinksHint> | null;
    return typeof value?.shown === 'number' ? { shown: value.shown, opened: value.opened === true } : NO_LINKS_HINT;
  } catch {
    return NO_LINKS_HINT;
  }
}
