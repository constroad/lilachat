import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShortcutRow } from '@lilachat/shared';
import { ChatQuickActions } from './ChatQuickActions';
import type { ChatCommands } from './useChatCommands';

const consumo: ShortcutRow = { kind: 'shortcut', appId: 'a2', appName: 'Portal', key: 'registrar_consumo', name: 'Registrar consumo' };
const commandsWith = (actions: ShortcutRow[], runAction = vi.fn()) => ({ actions, runRow: runAction, appAnswers: { runAction } }) as unknown as ChatCommands;

/** The ⚡ of a chat (R31/10): the actions an admin turned on for a channel or the chat with the app. */
describe('ChatQuickActions', () => {
  beforeEach(() => window.localStorage.clear());

  it('what is used most on this browser comes first, big (prototype `rayo`, José 16/12)', () => {
    // Arrange
    const rows = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ ...consumo, key, name: key }));
    const view = render(<ChatQuickActions commands={commandsWith(rows)} onWriteCommand={vi.fn()} />);
    const order = () => [...document.querySelectorAll('[data-testid^="accion-chat-"]')].map((row) => row.textContent);
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    expect(order()).toEqual(['a', 'b', 'c', 'd', 'e']);
    // Act
    fireEvent.click(screen.getByTestId('accion-chat-e'));
    view.rerender(<ChatQuickActions commands={commandsWith(rows)} onWriteCommand={vi.fn()} />);
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    // Assert
    expect(order()).toEqual(['e', 'a', 'b', 'c', 'd']);
  });

  it('Lila has one entry, first, and it opens the conversation (José 17/12)', () => {
    const lila: ShortcutRow = { kind: 'command', appId: 'a9', appName: 'Lila', key: 'lila', name: '/lila' };
    const onTalk = vi.fn();
    render(<ChatQuickActions commands={commandsWith([consumo, lila])} onWriteCommand={vi.fn()} onTalk={onTalk} />);
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    const rows = [...document.querySelectorAll('[data-testid^="accion-chat-"]')].map((row) => row.getAttribute('data-testid'));
    expect(rows).toEqual(['accion-chat-hablar-con-lila', 'accion-chat-registrar_consumo']);
    fireEvent.click(screen.getByTestId('accion-chat-hablar-con-lila'));
    expect(onTalk).toHaveBeenCalledWith('a9');
  });

  it('in the own chat the pill is the way in: no «Hablar con Obrix» row nor her command, the others stay (José 18/12)', () => {
    const obrix: ShortcutRow = { kind: 'command', appId: 'a9', appName: 'Portal', key: 'obrix', name: '/obrix' };
    render(<ChatQuickActions commands={commandsWith([consumo, obrix])} onWriteCommand={vi.fn()} onTalk={vi.fn()} talkIsButton />);
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    expect([...document.querySelectorAll('[data-testid^="accion-chat-"]')].map((row) => row.getAttribute('data-testid'))).toEqual(['accion-chat-registrar_consumo']);
  });

  it('a chat with no actions shows no ⚡', () => {
    // Arrange / Act
    render(<ChatQuickActions commands={commandsWith([])} onWriteCommand={vi.fn()} />);
    // Assert
    expect(screen.queryByTestId('btn-acciones-chat')).not.toBeInTheDocument();
  });

  it('the ⚡ is a plain grey icon like the camera beside it, never amber (José 16/12)', () => {
    // Arrange / Act
    render(<ChatQuickActions commands={commandsWith([consumo])} onWriteCommand={vi.fn()} />);
    // Assert
    const button = screen.getByTestId('btn-acciones-chat');
    expect(button).toHaveClass('text-on-surface-variant');
    expect(button).not.toHaveClass('text-warning');
    expect(button.querySelector('svg')).toHaveAttribute('fill', 'none');
  });

  it('picking an action closes the list and runs it in the chat', () => {
    // Arrange
    const runAction = vi.fn();
    render(<ChatQuickActions commands={commandsWith([consumo], runAction)} onWriteCommand={vi.fn()} />);
    // Act
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    fireEvent.click(screen.getByTestId('accion-chat-registrar_consumo'));
    // Assert
    expect(runAction).toHaveBeenCalledWith(consumo);
    expect(screen.queryByTestId('hoja-acciones-chat')).not.toBeInTheDocument();
  });

  it('a command that needs its text goes to the field instead of running', () => {
    // Arrange
    const runAction = vi.fn();
    const onWriteCommand = vi.fn();
    const ordersCommand: ShortcutRow = { kind: 'command', appId: 'a2', appName: 'Portal', key: 'pedidos', name: '/pedidos', usageHint: '[cliente]' };
    render(<ChatQuickActions commands={commandsWith([ordersCommand], runAction)} onWriteCommand={onWriteCommand} />);
    // Act
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    fireEvent.click(screen.getByTestId('accion-chat-pedidos'));
    // Assert
    expect(onWriteCommand).toHaveBeenCalledWith('/pedidos ');
    expect(runAction).not.toHaveBeenCalled();
    expect(screen.queryByTestId('hoja-acciones-chat')).not.toBeInTheDocument();
  });

  it('a command without text runs from the list, like an action', () => {
    // Arrange
    const runAction = vi.fn();
    const clima: ShortcutRow = { kind: 'command', appId: 'a2', appName: 'Portal', key: 'clima', name: '/clima' };
    render(<ChatQuickActions commands={commandsWith([clima], runAction)} onWriteCommand={vi.fn()} />);
    // Act
    fireEvent.click(screen.getByTestId('btn-acciones-chat'));
    fireEvent.click(screen.getByTestId('accion-chat-clima'));
    // Assert
    expect(runAction).toHaveBeenCalledWith(clima);
  });
});
