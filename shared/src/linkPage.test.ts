import { describe, expect, it } from 'vitest';
import { buildCategoryView, type LinkCard, type LinkNoteItem } from './linkNotes.js';
import { LINKS_HINT_MAX, NO_LINKS_HINT, linkGroupsOf, linkMetaOf, linkPageChips, linkPlays, linkRowMetaOf, linkTitleOf, linksHintOpened, linksHintShown, parseLinksHint, savedLinksLine, serializeLinksHint, showsLinksHint } from './linkPage.js';

/** The «Enlaces» page of a chat with categories (José 16/12, prototype out_o9/v8, option B). */
const card = (overrides: Partial<LinkCard> = {}): LinkCard => ({ url: 'https://www.instagram.com/reel/x', platform: 'instagram', format: 'reel', status: 'ready', author: 'estudio.motor', text: 'Cómo iluminar un producto', ...overrides });
let next = 0;
const item = (overrides: Partial<LinkCard> = {}): LinkNoteItem => {
  next += 1;
  return { seq: next, at: `2026-12-${String(1 + (next % 28)).padStart(2, '0')}T10:00:00.000Z`, link: card(overrides) };
};
const VIDEO = { id: 'c1', name: 'Videos con IA' };
const DESIGN = { id: 'c2', name: 'Diseño web' };

describe('what a link says', () => {
  it('its post first, then its network and who posted it', () => {
    expect(linkTitleOf(card())).toBe('Cómo iluminar un producto');
    expect(linkMetaOf(card())).toBe('Instagram · estudio.motor');
    expect(linkMetaOf(card({ platform: 'youtube', author: undefined }))).toBe('YouTube');
    expect(linkMetaOf(card({ platform: 'web', format: 'page', url: 'https://www.normasviales.pe/tabla', author: undefined }))).toBe('Web · normasviales.pe');
  });

  it('why there is nothing to say: it only asks to comment, the network hides it or Lila is reading it', () => {
    expect(linkTitleOf(card({ commentBait: 'GUIA' }))).toBe('Solo pide comentar GUIA, no trae contenido');
    expect(linkTitleOf(card({ status: 'unreadable', text: undefined }))).toBe('Instagram no deja ver este enlace');
    expect(linkTitleOf(card({ status: 'unreadable', platform: 'web', url: 'https://www.a.pe/x' }))).toBe('a.pe no deja ver este enlace');
    expect(linkTitleOf(card({ status: 'pending', text: undefined }))).toBe('Obrix lo está leyendo…');
    expect(linkTitleOf(card({ text: undefined, url: 'https://www.a.pe/guia/' }))).toBe('a.pe/guia');
  });

  it('an unreadable one says in its row how to try again', () => {
    expect(linkRowMetaOf(card({ status: 'unreadable' }))).toBe('Toca ⋮ para reintentar');
    expect(linkRowMetaOf(card())).toBe('Instagram · estudio.motor');
  });

  it('plays what moves, if it could be read', () => {
    expect(linkPlays(card({ format: 'short' }))).toBe(true);
    expect(linkPlays(card({ format: 'post' }))).toBe(false);
    expect(linkPlays(card({ status: 'unreadable' }))).toBe(false);
  });
});

describe('the page', () => {
  it('says how many are saved and where', () => {
    expect(savedLinksLine(11, { kind: 'notas', name: 'IA links' })).toBe('11 guardados en IA links');
    expect(savedLinksLine(1, { kind: 'direct', name: 'Wilson' })).toBe('1 guardado con Wilson');
    expect(savedLinksLine(5, { kind: 'group', name: '# planta' })).toBe('5 guardados en planta');
    expect(savedLinksLine(4, { kind: 'notas', name: 'Tú' })).toBe('4 guardados en tu chat');
    expect(savedLinksLine(0, { kind: 'direct', name: 'Wilson' })).toBe('');
  });

  it('a chip per category and one for what to review, each link counted once', () => {
    const items = [item({ categoryId: 'c1' }), item({ categoryId: 'c1', commentBait: 'GUIA' }), item({ status: 'unreadable' })];
    const chips = linkPageChips(buildCategoryView(items, [VIDEO, DESIGN], { query: '' }));
    expect(chips.map((chip) => [chip.id, chip.name, chip.count])).toEqual([['all', 'Todos', 3], ['c1', 'Videos con IA', 2], ['c2', 'Diseño web', 0], ['none', 'Sin categoría', 1], ['review', 'Por revisar', 2]]);
    expect(linkPageChips(buildCategoryView([item({ categoryId: 'c1' })], [VIDEO], { query: '' })).some((chip) => chip.id === 'review')).toBe(false);
  });

  it('«Por revisar» puts both kinds together', () => {
    const items = [item({ categoryId: 'c1' }), item({ categoryId: 'c1', commentBait: 'GUIA' }), item({ status: 'unreadable' })];
    const view = buildCategoryView(items, [VIDEO], { query: '', only: 'review' });
    expect(linkGroupsOf(view, { only: 'review', query: '' })).toEqual([expect.objectContaining({ id: 'review', name: 'Por revisar', count: 2, more: false })]);
  });

  it('«Todos» shows the newest three of each and offers the rest; a category or a search shows them all', () => {
    const items = Array.from({ length: 5 }, () => item({ categoryId: 'c1' }));
    const groups = (only: string, query = '') => linkGroupsOf(buildCategoryView(items, [VIDEO], { query, only }), { only, query });
    expect(groups('all')[0]).toMatchObject({ count: 5, more: true });
    expect(groups('all')[0]!.items).toHaveLength(3);
    expect(groups('c1')[0]).toMatchObject({ more: false });
    expect(groups('c1')[0]!.items).toHaveLength(5);
    expect(groups('all', 'iluminar')[0]!.items).toHaveLength(5);
  });
});

describe('the ring on the bookmarks icon: a help, not an ornament', () => {
  const ready = { links: 4, reducedMotion: false };
  it('shows in a chat with saved links, at most three times in all', () => {
    let hint = NO_LINKS_HINT;
    for (let time = 0; time < LINKS_HINT_MAX; time += 1) {
      expect(showsLinksHint(hint, ready)).toBe(true);
      hint = linksHintShown(hint);
    }
    expect(showsLinksHint(hint, ready)).toBe(false);
  });

  it('never again once the icon was tapped, nor without links, nor with reduced motion', () => {
    expect(showsLinksHint(linksHintOpened(NO_LINKS_HINT), ready)).toBe(false);
    expect(showsLinksHint(NO_LINKS_HINT, { ...ready, links: 0 })).toBe(false);
    expect(showsLinksHint(NO_LINKS_HINT, { ...ready, reducedMotion: true })).toBe(false);
  });

  it('is kept on the device; garbage reads as new', () => {
    expect(parseLinksHint(serializeLinksHint({ shown: 2, opened: true }))).toEqual({ shown: 2, opened: true });
    expect(parseLinksHint('{"shown":"x"}')).toEqual(NO_LINKS_HINT);
    expect(parseLinksHint('nope')).toEqual(NO_LINKS_HINT);
    expect(parseLinksHint(null)).toEqual(NO_LINKS_HINT);
  });
});
