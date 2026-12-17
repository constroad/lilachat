import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatList } from './ChatList';
import type { ChatSummary } from './types';

/** The personal list on a phone after the One UI redesign (batch 1, José 15/12). */
const chat = (over: Partial<ChatSummary> = {}): ChatSummary => ({ id: 'c1', kind: 'group', name: 'Familia', memberIds: ['u1', 'u2'], lastSeq: 3, unread: 0, lastMessage: { seq: 3, body: 'Llego tarde', senderId: 'u2', at: new Date().toISOString() }, othersReadSeq: 0, othersDeliveredSeq: 0, ...over });
const base = { selectedChatId: null, query: '', onQueryChange: () => undefined, onSelect: () => undefined, loading: false, onNewChat: () => undefined, onNewGroup: () => undefined, onAgenda: () => undefined, onNewBorrador: () => undefined, onAccion: () => undefined, jwt: 'jwt-de-prueba', me: { name: 'José', phone: '902049935' } };

describe('ChatList on a phone (One UI header)', () => {
  it('top left the Lilachat logo and name open the switcher, never «Personal»; «Chats» counts the unread', async () => {
    // Arrange
    const onSpaces = vi.fn();
    render(<ChatList {...base} phone onSpaces={onSpaces} elsewhere={4} chats={[chat({ id: 'a', unread: 3 }), chat({ id: 'b', markedUnread: true }), chat({ id: 'c' })]} />);
    // Act
    await userEvent.click(screen.getByTestId('btn-espacios'));
    // Assert
    expect(onSpaces).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('btn-espacios')).toHaveTextContent('Obrix');
    expect(screen.getByTestId('btn-espacios')).not.toHaveTextContent('Personal');
    expect(screen.getByTestId('badge-otros-espacios')).toHaveTextContent('4');
    expect(screen.getByTestId('chats-sin-leer')).toHaveTextContent('2 sin leer');
  });

  it('the avatar opens Ajustes; no pencil, theme or settings foot in the header (the bar and Ajustes hold them)', async () => {
    // Arrange
    const onProfile = vi.fn();
    render(<ChatList {...base} phone onProfile={onProfile} onSettings={() => undefined} chats={[chat()]} />);
    // Act
    await userEvent.click(screen.getByTestId('btn-perfil'));
    // Assert
    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('btn-lapiz-nuevo-chat')).toBeNull();
    expect(screen.queryByTestId('btn-tema')).toBeNull();
    expect(screen.queryByTestId('btn-ajustes')).toBeNull();
    expect(screen.queryByTestId('btn-menu')).toBeNull();
  });

  it('the rows sit in one rounded card; the desk keeps them bare with its own header', () => {
    // Arrange
    const { rerender } = render(<ChatList {...base} phone chats={[chat({ id: 'a' }), chat({ id: 'b', name: 'Obra' })]} />);
    // Assert
    expect(within(screen.getByTestId('tarjeta-de-chats')).getAllByRole('button', { name: /Familia|Obra/ }).length).toBeGreaterThanOrEqual(2);
    // Act
    rerender(<ChatList {...base} chats={[chat({ id: 'a' })]} />);
    // Assert
    expect(screen.queryByTestId('tarjeta-de-chats')).toBeNull();
    expect(screen.getByTestId('btn-lapiz-nuevo-chat')).toBeInTheDocument();
    expect(screen.queryByTestId('chats-sin-leer')).toBeNull();
  });

  it('«Marcar todo como leído» sits under «No leídos», as in the APK (José 17/12)', async () => {
    render(<ChatList {...base} phone chats={[chat({ unread: 2 })]} />);
    expect(screen.queryByTestId('btn-leer-todo')).toBeNull();
    await userEvent.click(screen.getByTestId('filtro-no-leidos'));
    expect(screen.getByTestId('btn-leer-todo')).toHaveTextContent('Marcar todo como leído');
  });
});
