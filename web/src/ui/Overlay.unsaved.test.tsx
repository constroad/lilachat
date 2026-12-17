import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Overlay } from './Overlay';

/** José 17/12: Back closes what is on top; a form half filled must not go with it unasked. */
const wait = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 160)));
const back = async () => {
  history.back();
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 40)));
  await wait();
};

describe('a window with something written', () => {
  beforeEach(() => {
    window.matchMedia = (() => ({ matches: true })) as unknown as typeof window.matchMedia;
    history.pushState(null, '', '/c/one');
  });
  afterEach(async () => {
    cleanup();
    await wait();
  });

  it('Back asks, and only «Descartar» closes it', async () => {
    const onClose = vi.fn();
    render(<Overlay title="Registrar pago" onClose={onClose} unsaved>monto</Overlay>);
    await wait();
    await back();
    expect(onClose).not.toHaveBeenCalled();
    // A second Back answers the question with «Cancelar»: the form stays.
    await back();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await back();
    await act(async () => fireEvent.click(screen.getByTestId('btn-confirmar')));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(location.pathname).toBe('/c/one');
  });

  it('with nothing written it just closes', async () => {
    const onClose = vi.fn();
    render(<Overlay title="Registrar pago" onClose={onClose}>monto</Overlay>);
    await wait();
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
