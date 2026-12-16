import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MobileNav } from './MobileNav';

describe('MobileNav (the phone\'s floating bar, One UI redesign, José 15/12)', () => {
  it('draws the four personal tabs with Llamadas and no Ajustes, lights the active one and says which was tapped', () => {
    // Arrange
    const onPick = vi.fn();
    render(<MobileNav place="personal" active="agenda" counts={{ agenda: 3 }} onPick={onPick} />);
    // Act
    fireEvent.click(screen.getByTestId('tab-calls'));
    // Assert
    const bar = screen.getByTestId('barra-de-pestanas');
    expect(within(bar).getAllByRole('button').map((button) => button.textContent)).toEqual(['Chats', 'Llamadas', '3Pendientes', 'Encuestas']);
    expect(screen.queryByTestId('tab-ajustes')).toBeNull();
    expect(screen.getByTestId('tab-agenda')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('tab-chats')).not.toHaveAttribute('aria-current');
    expect(onPick).toHaveBeenCalledWith('calls');
  });

  it('in a space: Chats, Llamadas, Directorio and Menciones, with the mentions count capped', () => {
    render(<MobileNav place="prospects" active="chats" counts={{ mentions: 120 }} onPick={() => undefined} />);
    expect(screen.getByTestId('tab-directory')).toHaveTextContent('Directorio');
    expect(screen.getByTestId('contador-mentions')).toHaveTextContent('99+');
    expect(screen.queryByTestId('tab-encuestas')).toBeNull();
  });

  it('the list\'s pencil becomes the round button beside the bar, only when the list has one', () => {
    // Arrange
    const onCompose = vi.fn();
    const { rerender } = render(<MobileNav place="personal" active="chats" onPick={() => undefined} onCompose={onCompose} />);
    // Act
    fireEvent.click(screen.getByTestId('btn-lapiz-nuevo-chat'));
    // Assert
    expect(onCompose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('barra-de-pestanas')).not.toContainElement(screen.getByTestId('btn-lapiz-nuevo-chat'));
    rerender(<MobileNav place="prospects" active="chats" onPick={() => undefined} />);
    expect(screen.queryByTestId('btn-lapiz-nuevo-chat')).toBeNull();
  });
});
