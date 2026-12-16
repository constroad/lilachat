import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkCard, LinkNoteItem } from '@lilachat/shared';
import { MoveLinkSheet } from './MoveLinkSheet';
import { forgetLinkNotes, useLinkNotes } from './linkNotesStore';

const capi: LinkCard = { url: 'https://www.instagram.com/reel/kokoro/', platform: 'instagram', format: 'reel', status: 'ready', author: 'Capi', text: 'Kokoro: voz de estudio en local', categoryId: 'voice', categoryBy: 'lila' };
const item: LinkNoteItem = { seq: 7, at: '2026-11-09T15:00:00.000Z', link: capi };
const notes = {
  enabled: true,
  categories: [{ id: 'ads', name: 'Publicidad y ventas' }, { id: 'voice', name: 'Video, voz e imagen' }],
  items: [item, { seq: 8, at: '2026-11-10T15:00:00.000Z', link: { ...capi, categoryId: 'ads' } }],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  forgetLinkNotes();
  vi.unstubAllGlobals();
});

const open = (over: Partial<Parameters<typeof MoveLinkSheet>[0]> = {}) => {
  const onClose = vi.fn();
  const onSaid = vi.fn();
  render(<MoveLinkSheet jwt="t" chatId="n1" item={item} notes={notes} onClose={onClose} onSaid={onSaid} {...over} />);
  return { onClose, onSaid };
};

describe('«Mover a» (prototype out_o9/v8)', () => {
  it('says which link it is and marks its category', () => {
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('Kokoro: voz de estudio en localInstagram · Capi');
    expect(screen.getByTestId('mover-a-voice')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('mover-a-ads')).not.toHaveAttribute('aria-current');
    expect(screen.queryByTestId('btn-reintentar-hoja')).toBeNull();
  });

  it('one click moves it, and the page in memory takes the new card', async () => {
    // Arrange
    const moved = { ...capi, categoryId: 'ads', categoryBy: 'user' as const };
    const fetchMock = vi.fn(async (url: string) => (url.endsWith('/links') ? json(notes) : json({ ok: true, link: moved })));
    vi.stubGlobal('fetch', fetchMock);
    const store = renderHook(() => useLinkNotes('t', 'n1', true));
    await waitFor(() => expect(store.result.current.state.status).toBe('ready'));
    const { onClose, onSaid } = open();
    // Act
    fireEvent.click(screen.getByTestId('mover-a-ads'));
    // Assert
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/messages/7/link-category', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ categoryId: 'ads' }) }));
    expect(store.result.current.state.notes?.items[0]?.link).toEqual(moved);
    expect(onSaid).toHaveBeenCalledWith('Movido a Publicidad y ventas');
  });

  it('its own category only closes: nothing is asked to the server', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { onClose } = open();
    fireEvent.click(screen.getByTestId('mover-a-voice'));
    expect(onClose).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('«Sin categoría» sends null', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true, link: { ...capi, categoryId: null, categoryBy: 'user' } }));
    vi.stubGlobal('fetch', fetchMock);
    open();
    fireEvent.click(screen.getByTestId('mover-a-none'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/messages/7/link-category', expect.objectContaining({ body: JSON.stringify({ categoryId: null }) })));
  });

  it('a new category is created and takes the link', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url: string) => url.endsWith('/links') ? json(notes) : (url.endsWith('/link-categories') ? json({ ok: true, category: { id: 'claude', name: 'Claude y skills' } }) : json({ ok: true, link: { ...capi, categoryId: 'claude' } })));
    vi.stubGlobal('fetch', fetchMock);
    const { onSaid } = open();
    // Act
    fireEvent.click(screen.getByTestId('btn-nueva-categoria'));
    fireEvent.change(screen.getByTestId('campo-nueva-categoria'), { target: { value: 'Claude y skills' } });
    fireEvent.click(screen.getByTestId('campo-nueva-categoria-guardar'));
    // Assert
    await waitFor(() => expect(onSaid).toHaveBeenCalledWith('Movido a Claude y skills'));
    expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/messages/7/link-category', expect.objectContaining({ body: JSON.stringify({ categoryId: 'claude' }) }));
  });

  it('a refusal says why and keeps the sheet open', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ message: 'Ya hay una categoría con ese nombre.' }, 409)));
    const { onClose } = open();
    fireEvent.click(screen.getByTestId('btn-nueva-categoria'));
    fireEvent.change(screen.getByTestId('campo-nueva-categoria'), { target: { value: 'Publicidad y ventas' } });
    fireEvent.click(screen.getByTestId('campo-nueva-categoria-guardar'));
    expect(await screen.findByTestId('problema-enlaces')).toHaveTextContent('Ya hay una categoría con ese nombre.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('one that could not be read can be read again', async () => {
    const fetchMock = vi.fn(async () => json({ ok: true }, 202));
    vi.stubGlobal('fetch', fetchMock);
    const { onSaid } = open({ item: { ...item, link: { ...capi, status: 'unreadable' } } });
    fireEvent.click(screen.getByTestId('btn-reintentar-hoja'));
    await waitFor(() => expect(onSaid).toHaveBeenCalledWith('Leyendo otra vez'));
    expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/messages/7/link-refresh', expect.objectContaining({ method: 'POST' }));
  });

  it('a channel member (José 30/11) moves it but cannot create a category', () => {
    open({ notes: { ...notes, canEdit: false } });
    expect(screen.getByTestId('mover-a-ads')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-nueva-categoria')).toBeNull();
  });
});
