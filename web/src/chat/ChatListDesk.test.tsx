import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatList } from './ChatList';
import type { ChatSummary } from './types';

/** The personal list on the desk after One UI batch 3 (prototype `out_o9/v5` › Escritorio). */
const chat = (over: Partial<ChatSummary> = {}): ChatSummary => ({ id: 'c1', kind: 'group', name: 'Familia', memberIds: ['u1', 'u2'], lastSeq: 3, unread: 0, lastMessage: { seq: 3, body: 'Llego tarde', senderId: 'u2', at: new Date().toISOString() }, othersReadSeq: 0, othersDeliveredSeq: 0, ...over });
const base = { selectedChatId: null, query: '', onQueryChange: () => undefined, onSelect: () => undefined, loading: false, onNewChat: () => undefined, onNewGroup: () => undefined, onAgenda: () => undefined, onNewBorrador: () => undefined, onAccion: () => undefined, jwt: 'jwt-de-prueba' };

describe('ChatList on the desk (One UI batch 3)', () => {
  it('the phone heading beside the rail: the switcher top left, a big «Chats» and its unread, the rows in one card', async () => {
    // Arrange
    const onSpaces = vi.fn();
    render(<ChatList {...base} desk width={370} onSpaces={onSpaces} elsewhere={2} chats={[chat({ id: 'a', unread: 1 }), chat({ id: 'b' })]} />);
    // Act
    await userEvent.click(screen.getByTestId('btn-espacios'));
    // Assert
    expect(onSpaces).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Chats' })).toBeInTheDocument();
    expect(screen.getByTestId('chats-sin-leer')).toHaveTextContent('1 sin leer');
    expect(screen.getByTestId('badge-otros-espacios')).toHaveTextContent('2');
    expect(screen.getByTestId('tarjeta-de-chats')).toBeInTheDocument();
  });

  it('no avatar, theme or pencil in the header (the rail holds me); the list folds from the pinned actions', async () => {
    // Arrange
    const onCollapse = vi.fn();
    render(<ChatList {...base} desk width={370} onCollapse={onCollapse} chats={[chat()]} />);
    // Act
    await userEvent.click(screen.getByTestId('btn-plegar-lista'));
    // Assert
    expect(onCollapse).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('btn-perfil')).toBeNull();
    expect(screen.queryByTestId('btn-tema')).toBeNull();
    expect(screen.queryByTestId('btn-lapiz-nuevo-chat')).toBeNull();
    expect(screen.getByTestId('lista-desplazable').className).toContain('pb-4');
  });
});
