import { describe, expect, it } from 'vitest';
import { buildCategoryView, linkGroupsOf, type LinkCard, type LinkCategory, type LinkNoteItem } from '@lilachat/shared';
import { applyLinkUpdate, categoryNameOf, categoryNameProblem, listRowsOf, pageSplitOf, placeholderKindOf } from './linkView';

/** José's «IA links» notes chat (18/11): real Mongo ids, real links. */
const ADS = '673b1f0e9d2c4a0012ab34c1';
const VOICE = '673b1f0e9d2c4a0012ab34c2';
const categories: LinkCategory[] = [
  { id: ADS, name: 'Publicidad y ventas' },
  { id: VOICE, name: 'Video, voz e imagen' },
];

const card = (overrides: Partial<LinkCard>): LinkCard => ({ url: 'https://www.instagram.com/reel/DQx1aBcD2eF/', platform: 'instagram', format: 'reel', status: 'ready', ...overrides });
const item = (seq: number, day: string, overrides: Partial<LinkCard> = {}): LinkNoteItem => ({ seq, at: `2026-11-${day}T15:20:00.000Z`, link: card(overrides) });

const items: LinkNoteItem[] = [
  item(101, '02', { categoryId: ADS, author: 'Ignacio Miranda' }),
  item(102, '09', { categoryId: VOICE, author: 'Capi' }),
  item(103, '14', { categoryId: ADS, author: 'Alberto León' }),
  item(104, '17', { categoryId: ADS, author: 'Erik Taveras' }),
  item(105, '15', { categoryId: ADS, author: 'Ana Ruiz' }),
  item(106, '16', { categoryId: null, commentBait: 'NICHO' }),
  item(107, '16', { status: 'unreadable' }),
];
const rowsOf = (only = 'all', columns = 1) => listRowsOf(linkGroupsOf(buildCategoryView(items, categories, { query: '', only }), { only, query: '' }), columns);

describe('the rows of the «Enlaces» list', () => {
  it('a header per group, then its links: the ends of the group say so, to round its card', () => {
    // Act
    const rows = rowsOf();
    // Assert
    expect(rows[0]).toMatchObject({ kind: 'header', id: ADS, name: 'Publicidad y ventas', count: 4, more: true });
    expect(rows.slice(1, 4).map((row) => row.kind === 'links' && [row.items[0]!.seq, row.first, row.last])).toEqual([[104, true, false], [105, false, false], [103, false, true]]);
    expect(rows[4]).toMatchObject({ kind: 'header', id: VOICE, count: 1, more: false });
    expect(rows[5]).toMatchObject({ kind: 'links', first: true, last: true });
  });

  it('two columns pair the links, the odd one alone at the end', () => {
    expect(rowsOf(ADS, 2).filter((row) => row.kind === 'links').map((row) => row.kind === 'links' && row.items.length)).toEqual([2, 2]);
    expect(rowsOf(VOICE, 2).at(-1)).toMatchObject({ kind: 'links', items: [{ seq: 102 }] });
  });

  it('every row has a unique key', () => {
    const rows = rowsOf('all', 2);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
  });
});

describe('how the page splits its width', () => {
  it('a phone has chips and one link per row; a turned one, a narrow column; a tablet, a column and a grid', () => {
    expect(pageSplitOf(360)).toEqual({ categories: 0, columns: 1 });
    expect(pageSplitOf(490)).toEqual({ categories: 168, columns: 1 });
    expect(pageSplitOf(840)).toEqual({ categories: 232, columns: 2 });
    expect(pageSplitOf(1600)).toEqual({ categories: 232, columns: 3 });
  });
});

describe('a link card that arrives by socket (`msg.link`)', () => {
  it('replaces the card of a link already in the view', () => {
    const moved = applyLinkUpdate(items, 102, card({ categoryId: ADS, categoryBy: 'user', author: 'Capi' }));
    expect(moved?.find((one) => one.seq === 102)?.link).toMatchObject({ categoryId: ADS, categoryBy: 'user' });
    expect(moved?.find((one) => one.seq === 101)).toBe(items[0]);
  });

  it('a link the view does not have asks for a reload (the frame has no date)', () => {
    expect(applyLinkUpdate(items, 999, card({}))).toBeNull();
  });
});

describe('texts of a card', () => {
  it('the category’s name, «Sin categoría» when it has none or it was merged away', () => {
    expect(categoryNameOf(categories, ADS)).toBe('Publicidad y ventas');
    expect(categoryNameOf(categories, null)).toBe('Sin categoría');
    expect(categoryNameOf(categories, '673b1f0e9d2c4a0012ab34ff')).toBe('Sin categoría');
  });

  it('the placeholder of a card without image', () => {
    expect(placeholderKindOf(card({ format: 'reel' }))).toBe('play');
    expect(placeholderKindOf(card({ platform: 'youtube', format: 'short' }))).toBe('play');
    expect(placeholderKindOf(card({ format: 'post' }))).toBe('post');
    expect(placeholderKindOf(card({ platform: 'web', format: 'page' }))).toBe('page');
    expect(placeholderKindOf(card({ status: 'unreadable' }))).toBe('locked');
  });
});

describe('a new or renamed category, checked before the server', () => {
  it('empty, too long or repeated (accents and case folded) is refused', () => {
    expect(categoryNameProblem('   ', categories)).toBe('Escribe un nombre.');
    expect(categoryNameProblem('x'.repeat(41), categories)).toBe('Máximo 40 letras.');
    expect(categoryNameProblem('video, VOZ e imágen', categories)).toBe('Ya tienes una categoría con ese nombre.');
  });

  it('renaming a category to its own name with other case is fine', () => {
    expect(categoryNameProblem('publicidad y ventas', categories, ADS)).toBeNull();
  });

  it('past 12 categories it asks to merge first', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `673b1f0e9d2c4a0012ab35${String(index).padStart(2, '0')}`, name: `Tema ${index}` }));
    expect(categoryNameProblem('Otra', many)).toBe('Llegaste a 12 categorías: une dos antes de crear otra.');
  });
});
