import { describe, expect, it, vi } from 'vitest';
import type { CommandResponse, EphemeralAnswer } from './botCommands.js';
import { PAGE_TAP_FRESH_MS, PageOpener, pageOnlyOf, pageToOpen } from './pageAnswer.js';

const url = 'https://portal.example/public/test/cubicar';
/** What agentes answers for an `x-link` action (`lila/actions.ts`, `linkReply`). */
const linkAnswer: CommandResponse = { responseType: 'ephemeral', card: { kicker: 'Portal', title: 'Cubicar', fields: [], link: { label: 'Abrir', url } }, shareable: false };

describe('pageOnlyOf: an answer that is nothing but a page (José 16/12: the ⚡ opens it in one tap)', () => {
  it('the card of an `x-link` action is its address', () => {
    expect(pageOnlyOf(linkAnswer)).toBe(url);
  });

  it.each<[string, CommandResponse | undefined]>([
    ['no answer', undefined],
    ['a text', { responseType: 'ephemeral', text: 'Listo' }],
    ['a card without a link', { responseType: 'ephemeral', card: { title: 'Cubicar', fields: [] } }],
    ['a client link, whose card says until when it works', { responseType: 'ephemeral', card: { title: 'Enlace', fields: [{ label: 'Vigencia', value: '7 días' }], link: { label: 'Abrir enlace', url } } }],
    ['a card with a subtitle to read', { responseType: 'ephemeral', card: { title: 'Cubicar', subtitle: 'Cerrado hoy', fields: [], link: { label: 'Abrir', url } } }],
    ['a form', { ...linkAnswer, form: { id: 'f', title: 'F', schema: { type: 'object', properties: {} } } } as unknown as CommandResponse],
    ['a PDF, which opens in the viewer', { responseType: 'ephemeral', card: { title: 'COT-1', fields: [], link: { label: 'Ver PDF', url: 'https://portal.example/a.pdf' } } }],
    ['an address that is not https', { responseType: 'ephemeral', card: { title: 'Cubicar', fields: [], link: { label: 'Abrir', url: 'http://portal.example/x' } } }],
  ])('%s stays as an answer', (_name, response) => {
    expect(pageOnlyOf(response)).toBeNull();
  });
});

describe('pageToOpen', () => {
  const answer = (state: EphemeralAnswer['state']): Pick<EphemeralAnswer, 'state' | 'response'> => ({ state, response: linkAnswer });

  it('opens for the action just tapped', () => {
    expect(pageToOpen(answer('answered'), { at: 1000, promised: false, page: true }, 2000)).toBe(url);
  });

  it('a late answer does not open over something else, and only the ⚡ opens pages by itself', () => {
    expect(pageToOpen(answer('answered'), { at: 0, promised: false, page: true }, PAGE_TAP_FRESH_MS + 1)).toBeNull();
    expect(pageToOpen(answer('answered'), { at: 1000, promised: false }, 1000)).toBeNull();
    expect(pageToOpen(answer('answered'), undefined, 1000)).toBeNull();
    expect(pageToOpen(answer('pending'), { at: 1000, promised: false, page: true }, 1000)).toBeNull();
  });
});

describe('PageOpener', () => {
  const tap = () => ({ at: Date.now(), promised: false, page: true as const });
  const answered = { state: 'answered' as const, response: linkAnswer };
  const at = (place: string, opens = true) => {
    const open = vi.fn(() => opens);
    const opener = new PageOpener(open);
    opener.place = place;
    opener.onOpened = vi.fn();
    return { open, opener };
  };

  it('opens where it was asked and says so', async () => {
    const { open, opener } = at('c:1');
    expect(await opener.follow(answered, tap(), 'c:1')).toBe(true);
    expect(open).toHaveBeenCalledWith(url);
    expect(opener.onOpened).toHaveBeenCalledOnce();
  });

  it('in another chat, or once closed, it opens nothing; refused by the browser, it did not open', async () => {
    const moved = at('c:2');
    expect(await moved.opener.follow(answered, tap(), 'c:1')).toBe(false);
    const closed = at('');
    expect(await closed.opener.follow(answered, tap())).toBe(false);
    expect(closed.open).not.toHaveBeenCalled();
    const refused = at('c:1', false);
    expect(await refused.opener.follow(answered, tap())).toBe(false);
    expect(refused.opener.onOpened).not.toHaveBeenCalled();
  });
});
