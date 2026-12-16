import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkCard, LinkNoteItem } from '@lilachat/shared';
import { LinksPage } from './LinksPage';
import { forgetLinkNotes } from './linkNotesStore';

const card = (extra: Partial<LinkCard>): LinkCard => ({ url: 'https://www.instagram.com/reel/x/', platform: 'instagram', format: 'reel', status: 'ready', categoryBy: 'lila', ...extra });
const item = (seq: number, day: number, extra: Partial<LinkCard>): LinkNoteItem => ({ seq, at: `2026-11-${String(day).padStart(2, '0')}T15:00:00.000Z`, link: card(extra) });

const NOTES = {
  enabled: true,
  categories: [
    { id: 'ads', name: 'Publicidad y ventas' },
    { id: 'voice', name: 'Video, voz e imagen' },
  ],
  items: [
    item(1, 17, { author: 'Erik Taveras', text: 'Cómo instalar el MCP oficial de Meta', categoryId: 'ads', platform: 'facebook', format: 'video', url: 'https://www.facebook.com/share/v/1/' }),
    item(2, 14, { author: 'Alberto León', text: 'La IA hace que todos los anuncios se vean iguales', categoryId: 'ads' }),
    item(3, 2, { author: 'Ignacio Miranda', text: 'Meta sacó un MCP para WhatsApp', categoryId: 'ads' }),
    item(4, 1, { author: '@jsebas.yt', text: 'Comenta NICHO', commentBait: 'NICHO', categoryId: 'ads' }),
    item(5, 9, { author: 'Capi', text: 'Kokoro: voz de estudio en local', categoryId: 'voice' }),
    item(6, 8, { status: 'unreadable' }),
  ],
};
const CHAT = { id: 'n1', kind: 'notas' as const, name: 'IA links' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const wideScreen = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }));

async function openPage(body: unknown = NOTES) {
  const fetchMock = vi.fn(async () => json(body));
  vi.stubGlobal('fetch', fetchMock);
  const onClose = vi.fn();
  render(<LinksPage jwt="t" chat={CHAT} onClose={onClose} />);
  return { fetchMock, onClose };
}

afterEach(() => {
  forgetLinkNotes();
  vi.unstubAllGlobals();
});

describe('«Enlaces» on a phone (prototype out_o9/v8, option B)', () => {
  it('shows a skeleton, then how many, the chips and the newest three of each category', async () => {
    // Arrange / Act
    await openPage();
    // Assert
    expect(screen.getByTestId('enlaces-cargando')).toBeInTheDocument();
    expect(await screen.findByTestId('chip-all')).toHaveTextContent('Todos6');
    expect(screen.getByTestId('enlaces-guardados')).toHaveTextContent('6 guardados en IA links');
    expect(screen.getByTestId('chip-none')).toHaveTextContent('Sin categoría1');
    expect(screen.getByTestId('chip-review')).toHaveTextContent('Por revisar2');
    expect(screen.getByTestId('seccion-ads')).toHaveTextContent('Publicidad y ventas4');
    expect(screen.getByTestId('enlace-1')).toHaveTextContent('Cómo instalar el MCP oficial de MetaFacebook · Erik Taveras');
    expect(screen.queryByTestId('enlace-4')).toBeNull();
  });

  it('«Ver todos» picks that category and shows all of them', async () => {
    await openPage();
    fireEvent.click(await screen.findByTestId('ver-todas-ads'));
    expect(screen.getByTestId('chip-ads')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('enlace-4')).toHaveTextContent('Solo pide comentar NICHO, no trae contenido');
    expect(screen.queryByTestId('seccion-voice')).toBeNull();
  });

  it('«Por revisar» puts together the ones that only ask to comment and the unreadable ones', async () => {
    await openPage();
    fireEvent.click(await screen.findByTestId('chip-review'));
    expect(screen.getAllByTestId(/^enlace-\d$/).map((one) => one.dataset.testid)).toEqual(['enlace-6', 'enlace-4']);
    expect(screen.getByTestId('enlace-6')).toHaveTextContent('Toca ⋮ para reintentar');
  });

  it('the search folds accents, keeps the chip counts and closes back to the page', async () => {
    // Arrange
    const { onClose } = await openPage();
    await screen.findByTestId('chip-all');
    // Act
    fireEvent.click(screen.getByTestId('btn-buscar-enlaces'));
    fireEvent.change(screen.getByTestId('buscar-enlaces'), { target: { value: 'como instalar' } });
    // Assert
    expect(screen.getByTestId('enlace-1')).toBeInTheDocument();
    expect(screen.queryByTestId('enlace-2')).toBeNull();
    expect(screen.getByTestId('chip-all')).toHaveTextContent('Todos6');
    fireEvent.change(screen.getByTestId('buscar-enlaces'), { target: { value: 'zzz' } });
    expect(screen.getByTestId('enlaces-sin-resultados')).toHaveTextContent('Ningún enlace coincide con «zzz».');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('buscar-enlaces')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('back returns to the chat', async () => {
    const { onClose } = await openPage();
    await screen.findByTestId('chip-all');
    fireEvent.click(screen.getByTestId('btn-volver-enlaces'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a chat with no links says how to save one', async () => {
    const { onClose } = await openPage({ enabled: true, categories: [], items: [] });
    expect(await screen.findByTestId('enlaces-vacio')).toHaveTextContent('Comparte un reel o pega un enlace en el chat.');
    fireEvent.click(screen.getByText('Ir al chat'));
    expect(onClose).toHaveBeenCalled();
  });

  it('a failed read offers to try again', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => json({ message: 'Sin conexión. Revisa tu internet.' }, 503));
    vi.stubGlobal('fetch', fetchMock);
    render(<LinksPage jwt="t" chat={CHAT} onClose={vi.fn()} />);
    expect(await screen.findByTestId('enlaces-error')).toHaveTextContent('Sin conexión. Revisa tu internet.');
    fetchMock.mockResolvedValueOnce(json(NOTES));
    // Act
    fireEvent.click(screen.getByTestId('btn-reintentar-enlaces'));
    // Assert
    expect(await screen.findByTestId('chip-all')).toBeInTheDocument();
  });

  it('the ⋮ of a link moves it, retries it or copies it', async () => {
    await openPage();
    fireEvent.click(await screen.findByTestId('mas-enlace-6'));
    expect(screen.getByTestId('mover-a-ads')).toBeInTheDocument();
    expect(screen.getByTestId('btn-reintentar-hoja')).toBeInTheDocument();
    expect(screen.getByTestId('btn-copiar-enlace')).toBeInTheDocument();
  });
});

describe('the ⋮ of the page: «Categorías»', () => {
  async function openMenu(body: unknown = NOTES) {
    const page = await openPage(body);
    await screen.findByTestId('chip-all');
    fireEvent.click(screen.getByTestId('btn-menu-enlaces'));
    return page;
  }

  it('renames a category', async () => {
    // Arrange
    const { fetchMock } = await openMenu();
    // Act
    fireEvent.click(screen.getByTestId('menu-renombrar'));
    fireEvent.click(screen.getByTestId('elegir-voice'));
    fireEvent.change(screen.getByTestId('campo-nombre-categoria'), { target: { value: 'Voz' } });
    fireEvent.click(screen.getByTestId('campo-nombre-categoria-guardar'));
    // Assert
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/link-categories/voice', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ name: 'Voz' }) })));
    await waitFor(() => expect(screen.queryByTestId('hoja-enlaces')).toBeNull());
  });

  it('merges two, saying what happens', async () => {
    const { fetchMock } = await openMenu();
    fireEvent.click(screen.getByTestId('menu-unir'));
    fireEvent.click(screen.getByTestId('elegir-voice'));
    expect(screen.getByTestId('hoja-enlaces')).toHaveTextContent('Sus enlaces pasan a la que elijas y «Video, voz e imagen» desaparece.');
    fireEvent.click(screen.getByTestId('unir-con-none'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/link-categories/voice/merge', expect.objectContaining({ method: 'POST', body: JSON.stringify({ into: null }) })));
  });

  it('creates one, and a refusal says why and keeps the name', async () => {
    const { fetchMock } = await openMenu();
    fetchMock.mockResolvedValueOnce(json({ message: 'Ya hay una categoría con ese nombre.' }, 409));
    fireEvent.click(screen.getByTestId('menu-nueva-categoria'));
    fireEvent.change(screen.getByTestId('campo-nueva-categoria'), { target: { value: 'Publicidad y ventas' } });
    fireEvent.click(screen.getByTestId('campo-nueva-categoria-guardar'));
    expect(await screen.findByTestId('problema-enlaces')).toHaveTextContent('Ya hay una categoría con ese nombre.');
    expect(screen.getByTestId('campo-nueva-categoria')).toHaveValue('Publicidad y ventas');
  });

  it('stops sorting, after asking', async () => {
    const { fetchMock } = await openMenu();
    fireEvent.click(screen.getByTestId('menu-dejar-de-ordenar'));
    expect(fetchMock).not.toHaveBeenCalledWith('/api/chats/n1/link-sorting', expect.anything());
    const dialog = await screen.findByText(/Tus categorías se guardan/);
    fireEvent.click(within(dialog.closest('[role="dialog"], [role="alertdialog"]') as HTMLElement).getByText('Dejar de ordenar'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/chats/n1/link-sorting', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ enabled: false }) })));
  });

  it('a channel member (José 30/11) filters and moves, with no ⋮ to change the categories', async () => {
    await openPage({ ...NOTES, canEdit: false });
    await screen.findByTestId('chip-voice');
    expect(screen.queryByTestId('btn-menu-enlaces')).toBeNull();
    fireEvent.click(screen.getByTestId('mas-enlace-5'));
    expect(screen.getByTestId('mover-a-ads')).toBeInTheDocument();
    expect(screen.queryByTestId('btn-nueva-categoria')).toBeNull();
  });
});

describe('«Enlaces» on a computer', () => {
  it('the categories go in a column and «Más viejos» turns the order around', async () => {
    // Arrange
    wideScreen();
    await openPage();
    // Act
    fireEvent.click(await screen.findByTestId('categoria-ads'));
    fireEvent.change(screen.getByTestId('orden-enlaces'), { target: { value: 'oldest' } });
    // Assert
    expect(screen.getByTestId('categoria-ads')).toHaveAttribute('aria-current', 'true');
    expect(screen.queryByTestId('chip-ads')).toBeNull();
    expect(screen.getAllByTestId(/^enlace-\d$/).map((one) => one.dataset.testid)).toEqual(['enlace-4', 'enlace-3', 'enlace-2', 'enlace-1']);
    // Review 18/11: a long author is cut inside its card, never past its border.
    expect(screen.getByTestId('enlace-1')).toHaveClass('min-w-0');
  });
});
