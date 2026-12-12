import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatSharedSection } from './ChatSharedSection';

/**
 * José 12/12: the Media of a chat showed only some photos and videos, not all of them like WhatsApp or Telegram.
 * The web drew three thumbnails of this browser's copy; now it is the whole chat, from the server.
 */
const at = new Date('2026-12-12T11:00:00Z').toISOString();
const photo = (seq: number, extra: Record<string, unknown> = {}) => ({ chatId: 'c1', seq, at, senderId: 'u2', kind: 'image', chat: { kind: 'group', name: 'planta' }, media: { url: `https://lila.constroad.com/${seq}.jpg`, mime: 'image/jpeg' }, ...extra });
let urls: string[] = [];
beforeEach(() => {
  urls = [];
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url);
    const query = new URL(url, 'http://x').searchParams;
    if (query.get('tab') === 'links') return new Response(JSON.stringify({ items: [{ ...photo(7), kind: 'text', media: undefined, link: 'https://constroad.com/obra' }], hasMore: false, counts: { media: 3, docs: 0, links: 1 } }), { status: 200 });
    const items = [photo(9), photo(8, { kind: 'video', fileIndex: 1, media: { url: 'https://lila.constroad.com/u3.mp4', thumbUrl: 'https://lila.constroad.com/u3.jpg', mime: 'video/mp4' } }), photo(8, { fileIndex: 0 })];
    return new Response(JSON.stringify({ items, hasMore: false, counts: { media: 3, docs: 0, links: 1 } }), { status: 200 });
  }));
});

describe('ChatSharedSection', () => {
  it('asks the server for the whole chat and draws every photo and video, with the real counts', async () => {
    render(<ChatSharedSection jwt="t" base={null} chatId="c1" secret={false} onVerFoto={() => undefined} />);
    expect(await screen.findByTestId('detalle-media-9')).toBeInTheDocument();
    expect(urls[0]).toContain('/api/media/chat/c1?tab=media');
    expect(screen.getByTestId('detalle-media-8-1')).toBeInTheDocument();
    expect(screen.getByTestId('detalle-media-8-0')).toBeInTheDocument();
    expect(screen.getByTestId('tab-media')).toHaveTextContent('Media 3');
    expect(screen.getByTestId('tab-links')).toHaveTextContent('Links 1');
  });

  it('a link opens in a new tab', async () => {
    render(<ChatSharedSection jwt="t" base={null} chatId="c1" secret={false} onVerFoto={() => undefined} />);
    await userEvent.click(await screen.findByTestId('tab-links'));
    expect(await screen.findByTestId('detalle-link-7-0')).toHaveAttribute('href', 'https://constroad.com/obra');
  });

  it('a secret chat never asks the server: it cannot see the files', async () => {
    render(<ChatSharedSection jwt="t" base={null} chatId="c1" secret onVerFoto={() => undefined} />);
    expect(await screen.findByText('Todavía no compartieron fotos ni videos.')).toBeInTheDocument();
    await waitFor(() => expect(urls).toEqual([]));
  });
});
