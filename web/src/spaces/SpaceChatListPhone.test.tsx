import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { channelToneOf, type ClientWorkspace } from '@lilachat/shared';
import type { ChatSummary } from '../chat/types';
import { SpaceChatList } from './SpaceChatList';
import { SpaceSwitcher } from './SpaceSwitcher';

/** The space list after the One UI redesign (batch 1, José 15/12, prototype `out_o9/v5`). */
let calls: { url: string; body: unknown }[] = [];

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(url.includes('read-all') ? {} : { message: 'No existe.' }), { status: url.includes('read-all') ? 200 : 404 });
    })
  );
});

const space = (extra: Partial<ClientWorkspace> = {}): ClientWorkspace => ({ id: 'w1', name: 'QA Obra', rubro: 'Construcción', joinPolicy: 'approval', role: 'owner', status: 'active', joinCode: 'QAOB-7K3P', members: 3, unreadChats: 0, ...extra });
const chat = (id: string, extra: Partial<ChatSummary>): ChatSummary => ({ id, kind: 'group', memberIds: [], lastSeq: 1, unread: 0, othersReadSeq: 0, othersDeliveredSeq: 0, lastMessage: null, ...extra }) as ChatSummary;
const list = (chats: ChatSummary[] | null, extra: Partial<Parameters<typeof SpaceChatList>[0]> = {}) => (
  <SpaceChatList space={space()} chats={chats} failed={false} onRetry={() => undefined} yo="u1" me={{ name: 'José', phone: '902049935' }} selectedChatId={null} onOpenChat={() => undefined} onAccion={() => undefined} onSwitch={() => undefined} onChannels={() => undefined} onInvite={() => undefined} onWorkspace={() => undefined} onNewDirect={() => undefined} jwt="jwt" {...extra} />
);

/** José 16/12: «las solicitudes de unirse a un espacio solo llegan al apk no llegaron a la web». */
describe('requests to come in, on top of the list', () => {
  it.each([['a phone', { phone: true }], ['the desk with its rail', { desk: true }], ['the desk', {}]])('on %s an admin sees how many wait and opens them; they go when answered', async (_where, place) => {
    const onWorkspace = vi.fn();
    const { rerender } = render(list([], { ...place, space: space({ role: 'admin', pendingRequests: 0 }), onWorkspace }));
    expect(screen.queryByTestId('espacio-requests')).toBeNull();
    rerender(list([], { ...place, space: space({ role: 'admin', pendingRequests: 2 }), onWorkspace }));
    expect(screen.getByTestId('espacio-requests')).toHaveTextContent('Solicitudes2');
    await userEvent.click(screen.getByTestId('espacio-requests'));
    expect(onWorkspace).toHaveBeenCalledWith('requests');
    rerender(list([], { ...place, space: space({ role: 'admin', pendingRequests: 0 }), onWorkspace }));
    expect(screen.queryByTestId('espacio-requests')).toBeNull();
  });

  it('a member sees nothing', () => {
    render(list([], { space: space({ role: 'member', pendingRequests: 2 }) }));
    expect(screen.queryByTestId('espacio-requests')).toBeNull();
  });

  it('the switcher says which other space has them', () => {
    const others = [space({ id: 'w1', role: 'admin', pendingRequests: 1 }), space({ id: 'w2', name: 'Planta', role: 'member', pendingRequests: 3 })];
    render(<SpaceSwitcher spaces={others} currentId={null} me={{ phone: '902049935' }} personalUnread={0} onPick={() => undefined} onJoin={() => undefined} onCreate={() => undefined} onClose={() => undefined} onOpen={() => undefined} />);
    expect(screen.getByTestId('solicitudes-w1')).toHaveTextContent('1 solicitud');
    expect(screen.queryByTestId('solicitudes-w2')).toBeNull();
  });
});

describe('SpaceChatList on a phone (One UI header)', () => {
  it('top left the space with the Lilachat badge opens the switcher; «Chats» says how many are unread', async () => {
    // Arrange
    const onSwitch = vi.fn();
    render(list([chat('c1', { name: 'planta', channel: { visibility: 'public' }, unread: 2 }), chat('d1', { kind: 'direct', name: 'Ana', markedUnread: true }), chat('c2', { name: 'general', channel: { visibility: 'public' } })], { phone: true, onSwitch }));
    // Act
    await userEvent.click(screen.getByTestId('titulo-espacio'));
    // Assert
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('titulo-espacio')).toHaveTextContent('QA Obra');
    expect(within(screen.getByTestId('titulo-espacio')).getByRole('img', { name: 'Obrix' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument();
    expect(screen.getByTestId('chats-sin-leer')).toHaveTextContent('2 sin leer');
  });

  it('one ⚡ and one avatar, pinned over the list; the avatar opens Ajustes', async () => {
    // Arrange
    const onProfile = vi.fn();
    render(list([], { phone: true, onProfile }));
    // Act
    await userEvent.click(screen.getByTestId('btn-perfil'));
    // Assert
    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('btn-acciones-espacio')).toHaveLength(1);
    expect(screen.getAllByTestId('btn-perfil')).toHaveLength(1);
    expect(screen.getByTestId('btn-acciones-espacio')).not.toHaveClass('bg-warning/10');
  });

  it('the compact bar with «Chats» fades in only once the title scrolled away', () => {
    // Arrange
    render(list([], { phone: true }));
    const bar = screen.getByTestId('barra-compacta');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    // Act
    fireEvent.scroll(screen.getByTestId('lista-desplazable'), { target: { scrollTop: 240 } });
    // Assert
    expect(bar).toHaveAttribute('aria-hidden', 'false');
    fireEvent.scroll(screen.getByTestId('lista-desplazable'), { target: { scrollTop: 0 } });
    expect(bar).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('SpaceChatList at every width', () => {
  it('Hilos and Menciones share one card; «Marcar todo como leído» reads the space\'s chats', async () => {
    // Arrange
    const onActivity = vi.fn();
    render(list([chat('c1', { name: 'planta', channel: { visibility: 'public' }, unread: 1 })], { onActivity, activity: { threads: 2, mentions: 1 } }));
    const card = screen.getByTestId('tarjeta-actividad');
    // Act
    await userEvent.click(within(card).getByTestId('chip-menciones'));
    await userEvent.click(screen.getByTestId('marcar-todo-leido'));
    // Assert
    expect(onActivity).toHaveBeenCalledWith('mentions');
    expect(within(card).getByTestId('chip-hilos')).toHaveTextContent('Hilos2');
    await waitFor(() => expect(calls.find((call) => call.url.includes('/api/chats/read-all'))?.body).toEqual({ workspaceId: 'w1' }));
  });

  it('with nothing unread there is no «Marcar todo como leído»; a failed save says so', async () => {
    // Arrange
    const onNotice = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    const { rerender } = render(list([chat('c1', { name: 'planta', channel: { visibility: 'public' } })], { onActivity: () => undefined, onNotice }));
    expect(screen.queryByTestId('marcar-todo-leido')).toBeNull();
    // Act
    rerender(list([chat('c1', { name: 'planta', channel: { visibility: 'public' }, unread: 4 })], { onActivity: () => undefined, onNotice }));
    await userEvent.click(screen.getByTestId('marcar-todo-leido'));
    // Assert
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('No se pudo marcar todo como leído. Revisa tu conexión.'));
  });

  it('a channel wears a tile in its own tone, # or the lock, in the white people wear on that tone', async () => {
    // Arrange
    render(list([chat('c1', { name: 'planta', channel: { visibility: 'public' } }), chat('c2', { name: 'gerencia', channel: { visibility: 'private' } })]));
    // Act
    const tile = within(await screen.findByTestId('canal-fila-c1')).getByTestId('tile-canal');
    // Assert
    expect(tile).toHaveAttribute('data-tone', channelToneOf('planta'));
    expect(tile).toHaveClass(`bg-${channelToneOf('planta')}`, 'text-on-avatar');
    expect(within(screen.getByTestId('canal-fila-c2')).getByTestId('tile-canal')).toHaveAttribute('data-tone', channelToneOf('gerencia'));
  });
});
