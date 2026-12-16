import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkCard } from '@lilachat/shared';
import { StoredLinkInBubble, storedLinkOf } from './StoredLinkInBubble';
import { forgetLinkNotes } from './linkNotesStore';

const notes = { enabled: true, categories: [{ id: 'ads', name: 'Publicidad y ventas' }], items: [] };
const link = (extra: Partial<LinkCard> = {}): LinkCard => ({ url: 'https://www.facebook.com/share/v/1/', platform: 'facebook', format: 'video', status: 'ready', author: 'IA Para Tu Negocio - Erik Taveras', text: 'Cómo instalar el MCP oficial de Meta', categoryId: 'ads', categoryBy: 'lila', ...extra });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function renderBubble(card: LinkCard) {
  const fetchMock = vi.fn(async () => json(notes));
  vi.stubGlobal('fetch', fetchMock);
  render(<StoredLinkInBubble jwt="t" chatId="n1" seq={3} at="2026-11-17T14:14:00.000Z" link={card} />);
  return fetchMock;
}

afterEach(() => {
  forgetLinkNotes();
  vi.unstubAllGlobals();
});

describe('the stored link in the chat (prototype out_o9/v8)', () => {
  it('draws what the post says, its network and author, and its category', async () => {
    renderBubble(link());
    expect(screen.getByTestId('enlace-guardado-3')).toHaveTextContent('Cómo instalar el MCP oficial de MetaFacebook · IA Para Tu Negocio - Erik Taveras');
    await waitFor(() => expect(screen.getByTestId('pastilla-categoria')).toHaveTextContent('Publicidad y ventas'));
  });

  it('a link without a category says «Sin categoría»', async () => {
    renderBubble(link({ categoryId: null }));
    await waitFor(() => expect(screen.getByTestId('pastilla-categoria')).toBeEnabled());
    expect(screen.getByTestId('pastilla-categoria')).toHaveTextContent('Sin categoría');
  });

  it('its category opens «Mover a»', async () => {
    renderBubble(link());
    await waitFor(() => expect(screen.getByTestId('pastilla-categoria')).toBeEnabled());
    fireEvent.click(screen.getByTestId('pastilla-categoria'));
    expect(screen.getByTestId('mover-a-ads')).toHaveAttribute('aria-current', 'true');
  });

  it('a post that only asks to comment says so', () => {
    renderBubble(link({ commentBait: 'NICHO', text: 'Comenta NICHO' }));
    expect(screen.getByTestId('enlace-guardado-3')).toHaveTextContent('Solo pide comentar NICHO, no trae contenido');
  });

  it('an unreadable link offers «Reintentar»', async () => {
    // Arrange
    const fetchMock = renderBubble(link({ status: 'unreadable', author: undefined, text: undefined }));
    expect(screen.getByTestId('enlace-guardado-3')).toHaveTextContent('Facebook no deja ver este enlace');
    fetchMock.mockResolvedValueOnce(json({ ok: true }, 202));
    // Act
    fireEvent.click(screen.getByTestId('btn-reintentar-enlace'));
    // Assert
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/messages/3/link-refresh', expect.objectContaining({ method: 'POST' })));
  });

  it('only a chat with categories on uses the stored card', () => {
    const message = { link: link() };
    expect(storedLinkOf(message, { kind: 'notas', linksSorted: true })).toEqual(link());
    expect(storedLinkOf(message, { kind: 'direct', linksSorted: true })).toEqual(link());
    expect(storedLinkOf(message, { kind: 'group', channel: { visibility: 'public' }, linksSorted: true })).toEqual(link());
    expect(storedLinkOf(message, { kind: 'group', linksSorted: true })).toBeNull();
    expect(storedLinkOf(message, { kind: 'notas' })).toBeNull();
    expect(storedLinkOf({ ...message, deletedAt: 'x' }, { kind: 'notas', linksSorted: true })).toBeNull();
  });
});
