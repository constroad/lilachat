import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ProspectView } from '@lilachat/shared';
import type { UndoToast } from '@lilachat/shared';
import { ProspectBoard, UndoToastView } from './ProspectBoard';
import { ME, minutesAgo, NOW, prospectOf } from './daliTestData';
import { sendChange } from './sellerDesk';

vi.mock('./sellerDesk', () => ({ sendChange: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ROSA = prospectOf({ id: 'p-rosa', chatId: 'c-rosa', name: 'Rosa Quispe', score: 86, stage: 'to_quote', readyAt: minutesAgo(20), version: 3 });
const PINOS = prospectOf({ id: 'p-pinos', chatId: 'c-pinos', name: 'Los Pinos', assignee: { id: 'u-ana', name: 'Ana Torres' } });

function renderBoard(prospects: ProspectView[]) {
  const handlers = { onOpen: vi.fn(), onChanged: vi.fn(), onStale: vi.fn(), onToast: vi.fn<(toast: UndoToast) => void>() };
  render(<ProspectBoard jwt="jwt" spaceId="s1" prospects={prospects} me={ME} unreadOf={() => 0} now={NOW} {...handlers} />);
  return handlers;
}

describe('ProspectBoard (IA link 346)', () => {
  it('draws the four columns with their counts and one button per card', () => {
    renderBoard([ROSA, PINOS]);
    expect(screen.getByTestId('columna-now').textContent).toContain('Atender ahora1');
    expect(screen.getByTestId('accion-p-rosa').textContent).toBe('Tomar');
    expect(screen.getByTestId('accion-p-pinos').textContent).toBe('Resultado');
    expect(screen.getByTestId('columna-closed').textContent).toContain('Nada aquí');
  });

  it('«Tomar» takes it and the toast undoes it, giving it back to nobody', async () => {
    // Arrange
    const taken = { ...ROSA, version: 4, assignee: { id: ME, name: 'José' } };
    vi.mocked(sendChange).mockResolvedValueOnce({ ok: true, prospect: taken }).mockResolvedValueOnce({ ok: true, prospect: { ...ROSA, version: 5 } });
    const { onChanged, onToast } = renderBoard([ROSA]);
    // Act
    await act(async () => fireEvent.click(screen.getByTestId('accion-p-rosa')));
    const toast = onToast.mock.calls[0]?.[0];
    await act(async () => toast?.undo?.());
    // Assert
    expect(sendChange).toHaveBeenNthCalledWith(1, 'jwt', 's1', ROSA, { assignee: 'me' });
    expect(toast?.text).toBe('Tomaste a Rosa');
    expect(sendChange).toHaveBeenNthCalledWith(2, 'jwt', 's1', taken, { assignee: null });
    expect(onChanged).toHaveBeenLastCalledWith({ ...ROSA, version: 5 });
  });
});

describe('UndoToastView', () => {
  it('«Deshacer» runs the undo and closes; the toast also leaves by itself', () => {
    vi.useFakeTimers();
    const undo = vi.fn(async () => undefined);
    const onClose = vi.fn();
    render(<UndoToastView toast={{ text: 'Tomaste a Rosa', undo }} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('deshacer'));
    expect(undo).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(6000));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
