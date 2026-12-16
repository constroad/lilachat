import { MAX_CATEGORY_NAME, MAX_LINK_CATEGORIES, type LinkCard, type LinkCategory, type LinkGroup, type LinkNoteItem } from '@lilachat/shared';

/**
 * What the APK draws of a chat's links (José 18/11; page «Enlaces» since 16/12, prototype out_o9/v8) on top of
 * `shared/linkPage.ts`. PURE: no react-native.
 */
export type LinkListRow =
  | { kind: 'header'; key: string; id: string; name: string; count: number; more: boolean }
  /** `first` and `last`: the rows of a group share one card, so only its ends are round. */
  | { kind: 'links'; key: string; items: LinkNoteItem[]; first: boolean; last: boolean };

const NO_CATEGORY = 'Sin categoría';

const chunk = (list: readonly LinkNoteItem[], size: number): LinkNoteItem[][] => {
  const groups: LinkNoteItem[][] = [];
  for (let start = 0; start < list.length; start += size) groups.push(list.slice(start, start + size));
  return groups;
};

/** The flat rows of the list: a header per group and its links, `columns` per row (a tablet's grid). */
export function listRowsOf(groups: readonly LinkGroup[], columns: number): LinkListRow[] {
  return groups.flatMap((group) => {
    const lines = chunk(group.items, Math.max(1, columns));
    const header: LinkListRow = { kind: 'header', key: `h:${group.id}`, id: group.id, name: group.name, count: group.count, more: group.more };
    return [header, ...lines.map((items, index): LinkListRow => ({ kind: 'links', key: `l:${group.id}:${items[0]!.seq}`, items, first: index === 0, last: index === lines.length - 1 }))];
  });
}

/** The categories sit in a column beside the links from this width on (dp): a tablet, or a turned phone's chat. */
const COLUMN_FROM = 440;
const WIDE_COLUMN_FROM = 640;
const NARROW_COLUMN = 168;
const WIDE_COLUMN = 232;
/** A link needs this much width (dp) in the grid: a tablet gets two or three. */
const GRID_LINK_MIN = 290;
const MAX_GRID_COLUMNS = 3;

/** How the page splits the width it really has: the categories' column (0: chips instead) and the links per row. */
export function pageSplitOf(width: number): { categories: number; columns: number } {
  if (width < COLUMN_FROM) return { categories: 0, columns: 1 };
  const categories = width < WIDE_COLUMN_FROM ? NARROW_COLUMN : WIDE_COLUMN;
  return { categories, columns: Math.min(MAX_GRID_COLUMNS, Math.max(1, Math.floor((width - categories) / GRID_LINK_MIN))) };
}

/** `msg.link` on the view: the new card in place, or `null` when the view does not have that link (reload: the frame has no date). */
export function applyLinkUpdate(items: readonly LinkNoteItem[], seq: number, link: LinkCard): LinkNoteItem[] | null {
  if (!items.some((one) => one.seq === seq)) return null;
  return items.map((one) => (one.seq === seq ? { ...one, link } : one));
}

export function categoryNameOf(categories: readonly LinkCategory[], categoryId: string | null | undefined): string {
  return categories.find((category) => category.id === categoryId)?.name ?? NO_CATEGORY;
}

export type PlaceholderKind = 'play' | 'post' | 'page' | 'locked';

/** The flat cover of a card without image: a play for what moves. */
export function placeholderKindOf(link: Pick<LinkCard, 'status' | 'format'>): PlaceholderKind {
  if (link.status === 'unreadable') return 'locked';
  if (link.format === 'reel' || link.format === 'video' || link.format === 'short') return 'play';
  return link.format === 'post' ? 'post' : 'page';
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();

/** The server's rules, said before the request: `null` when the name can be saved. */
export function categoryNameProblem(name: string, categories: readonly LinkCategory[], renaming?: string): string | null {
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Escribe un nombre.';
  if (clean.length > MAX_CATEGORY_NAME) return `Máximo ${MAX_CATEGORY_NAME} letras.`;
  if (categories.some((category) => category.id !== renaming && fold(category.name) === fold(clean))) return 'Ya tienes una categoría con ese nombre.';
  if (!renaming && categories.length >= MAX_LINK_CATEGORIES) return `Llegaste a ${MAX_LINK_CATEGORIES} categorías: une dos antes de crear otra.`;
  return null;
}
