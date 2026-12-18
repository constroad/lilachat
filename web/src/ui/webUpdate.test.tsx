import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NewVersionBand } from './NewVersionBand';
import { markSafe, markUnsaved } from '../local/unsavedWork';
import { Overlay } from './Overlay';
import { __resetWebUpdate, markWorkerWaiting } from './webUpdate';

const activate = vi.fn();
let newBundle = false;
vi.mock('./newVersion', () => ({ useNewWebVersion: () => newBundle, WEB_VERSION_RECHECK_MS: 30 * 60_000 }));
vi.mock('../pwa/serviceWorker', () => ({ activarVersionNueva: () => activate() }));

describe('NewVersionBand (pending 61)', () => {
  afterEach(() => {
    __resetWebUpdate();
    newBundle = false;
    activate.mockReset();
  });

  it('is hidden while nothing new is waiting', () => {
    // Act
    render(<NewVersionBand />);
    // Assert
    expect(screen.queryByTestId('banda-version-nueva')).toBeNull();
  });

  it('a waiting service worker shows ONE band, and «Recargar» activates it and says it is updating', () => {
    // Arrange
    render(<NewVersionBand />);
    act(() => markWorkerWaiting());
    // Act
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    // Assert
    expect(screen.getAllByTestId('banda-version-nueva')).toHaveLength(1);
    expect(activate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('btn-recargar-version').textContent).toBe('Actualizando…');
    expect((screen.getByTestId('btn-recargar-version') as HTMLButtonElement).disabled).toBe(true);
  });

  it('with only the new-bundle signal (no waiting flag) «Recargar» still goes through the worker door, never a bare reload (José 18/12: stuck on «Instalando…»)', () => {
    // Arrange
    newBundle = true;
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(<NewVersionBand />);
    // Act
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    // Assert
    expect(activate).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('a second click while updating does nothing more', () => {
    // Arrange
    render(<NewVersionBand />);
    act(() => markWorkerWaiting());
    // Act
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    // Assert
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('never reloads over a form half filled or something not sent: it says so, and then it does (José 17/12)', () => {
    // Arrange
    const form = (unsaved: boolean) => <><Overlay title="Nuevo" onClose={vi.fn()} unsaved={unsaved}>…</Overlay><NewVersionBand /></>;
    const { rerender } = render(form(true));
    act(() => markWorkerWaiting());
    // Act & Assert
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    expect(activate).not.toHaveBeenCalled();
    expect(screen.getByTestId('banda-version-nueva').textContent).toContain('Termina lo que estás llenando');
    rerender(form(false));
    act(() => markUnsaved('m1', 'message', 'saving'));
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    expect(activate).not.toHaveBeenCalled();
    act(() => markSafe('m1'));
    fireEvent.click(screen.getByTestId('btn-recargar-version'));
    expect(activate).toHaveBeenCalledTimes(1);
  });

  it('«Ahora no» puts it off half an hour', () => {
    vi.useFakeTimers();
    render(<NewVersionBand />);
    act(() => markWorkerWaiting());
    fireEvent.click(screen.getByTestId('btn-version-ahora-no'));
    expect(screen.queryByTestId('banda-version-nueva')).toBeNull();
    act(() => vi.advanceTimersByTime(30 * 60_000));
    expect(screen.getByTestId('banda-version-nueva')).toBeTruthy();
    vi.useRealTimers();
  });
});
