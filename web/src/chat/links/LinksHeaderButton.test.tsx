import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseLinksHint } from '@lilachat/shared';
import { LinksHeaderButton } from './LinksHeaderButton';
import { showsLinkSorting, type SortableChat } from './linksChat';
import { forgetLinkNotes } from './linkNotesStore';

const LINK = { url: 'https://youtu.be/x', platform: 'youtube', format: 'video', status: 'ready' };
const notes = (count: number) => ({ enabled: true, categories: [], items: Array.from({ length: count }, (_, index) => ({ seq: index + 1, at: '2026-12-01T10:00:00.000Z', link: LINK })) });
const reducedMotion = (on: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));
const answerWith = (count: number) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(notes(count)), { status: 200 })));
const hintOf = (userId: string) => parseLinksHint(localStorage.getItem(`lilachat.linksHint.${userId}`));

/** A chat opened and left: its own header each time. */
async function openChat(chatId: string, userId = 'jose') {
  const onOpen = vi.fn();
  const view = render(<LinksHeaderButton jwt="t" chatId={chatId} userId={userId} onOpen={onOpen} />);
  await waitFor(() => expect(fetch).toHaveBeenCalled());
  await new Promise((done) => setTimeout(done, 0));
  return { ...view, onOpen };
}

beforeEach(() => reducedMotion(false));
afterEach(() => {
  forgetLinkNotes();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('the bookmarks icon of the header (José 16/12)', () => {
  it('rings in the first three chats with links, in all and not in each', async () => {
    answerWith(2);
    const rang: boolean[] = [];
    for (const chatId of ['a', 'b', 'a', 'c']) {
      const { unmount } = await openChat(chatId);
      rang.push(screen.queryByTestId('aro-enlaces') !== null);
      unmount();
    }
    expect(rang).toEqual([true, true, true, false]);
  });

  it('never rings again once tapped, for that person', async () => {
    answerWith(2);
    const { onOpen, unmount } = await openChat('a');
    fireEvent.click(screen.getByTestId('btn-enlaces'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('aro-enlaces')).toBeNull();
    unmount();
    const again = await openChat('b');
    expect(screen.queryByTestId('aro-enlaces')).toBeNull();
    again.unmount();
    expect(hintOf('jose')).toEqual({ shown: 1, opened: true });
    await openChat('b', 'ana');
    expect(screen.getByTestId('aro-enlaces')).toBeInTheDocument();
  });

  it('a chat without links, or reduced motion, does not ring nor count', async () => {
    answerWith(0);
    (await openChat('a')).unmount();
    reducedMotion(true);
    answerWith(2);
    await openChat('b');
    expect(screen.queryByTestId('aro-enlaces')).toBeNull();
    expect(hintOf('jose')).toEqual({ shown: 0, opened: false });
  });
});

describe('which chats have it', () => {
  it.each<[string, SortableChat, boolean]>([
    ['a notes chat', { kind: 'notas', linksSorted: true }, true],
    ['a 1:1 (José 30/11)', { kind: 'direct', linksSorted: true }, true],
    ['a channel', { kind: 'group', channel: { visibility: 'public' }, linksSorted: true }, true],
    ['a notes chat with the switch off', { kind: 'notas' }, false],
    ['a plain group', { kind: 'group', linksSorted: true }, false],
    ['a secret 1:1', { kind: 'direct', encrypted: true, linksSorted: true }, false],
  ])('%s', (_, chat, expected) => {
    expect(showsLinkSorting(chat)).toBe(expected);
  });
});
