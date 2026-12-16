import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const api = vi.hoisted(() => vi.fn());
vi.mock('../../api', () => ({ api }));

import { CHAT_BACKGROUNDS } from '@lilachat/shared';
import { ChatBackgroundGallery } from './ChatBackgroundGallery';
import { ChatHeaderMoreMenu } from './ChatHeaderMoreMenu';

/** The gallery of chat backgrounds (José 15/12, «como un market»): groups, mini chats, a check on the one in use. */
describe('ChatBackgroundGallery', () => {
  beforeEach(() => {
    localStorage.clear();
    api.mockReset().mockResolvedValue({ ok: true, data: { id: 'degradado' } });
  });

  it('shows the six groups with a mini chat on every tile and «Degradado» checked', () => {
    // Act
    render(<ChatBackgroundGallery jwt="jwt" onClose={() => undefined} />);
    // Assert
    for (const name of ['Básicos', 'Degradados', 'Auroras', 'Texturas', 'Colores', 'Dibujos de obra']) expect(screen.getByRole('heading', { name })).toBeTruthy();
    expect(screen.getByTestId('fondo-degradado').getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByText('¿Ya salió el mixer?').length).toBe(CHAT_BACKGROUNDS.length);
  });

  it('a tap applies the background at once and saves it', () => {
    // Arrange
    render(<ChatBackgroundGallery jwt="jwt" onClose={() => undefined} />);
    // Act
    fireEvent.click(screen.getByTestId('fondo-topografico'));
    // Assert
    expect(screen.getByTestId('fondo-topografico').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('fondo-degradado').getAttribute('aria-checked')).toBe('false');
    expect(api).toHaveBeenCalledWith('/me/chat-background', { jwt: 'jwt', method: 'PUT', body: { id: 'topografico' } });
  });
});

describe('ChatHeaderMoreMenu (the ⋮ of the conversation)', () => {
  it('opens with «Fondo del chat», which opens the gallery', () => {
    // Arrange
    render(<ChatHeaderMoreMenu jwt="jwt" />);
    // Act
    fireEvent.click(screen.getByTestId('btn-mas-del-chat'));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Fondo del chat' }));
    // Assert
    expect(screen.getByRole('dialog', { name: 'Fondo del chat' })).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
