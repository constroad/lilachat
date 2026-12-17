import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UnsavedBand } from './UnsavedBand';
import { markSafe, markUnsaved } from './unsavedWork';

/** José 16/12: what the browser could not keep is said before closing, never lost in silence. */
describe('what would be lost if the page closed', () => {
  const closes = () => {
    const leaving = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(leaving);
    return !leaving.defaultPrevented;
  };
  afterEach(() => act(() => ['a', 'b', 'c', 'd'].forEach(markSafe)));

  it('nothing pending: no band and no question', () => {
    render(<UnsavedBand />);
    expect(screen.queryByTestId('aviso-sin-guardar')).toBeNull();
    expect(closes()).toBe(true);
  });

  it('says how much is missing, and the browser asks before closing', () => {
    render(<UnsavedBand />);
    act(() => {
      markUnsaved('a', 'file', 'refused');
      markUnsaved('b', 'file', 'refused');
      markUnsaved('c', 'message', 'refused');
      markUnsaved('d', 'report', 'refused');
    });
    expect(screen.getByRole('alert')).toHaveTextContent('No cierres Obrix: falta enviar 2 archivos, 1 mensaje y los cambios de un informe y este navegador no pudo guardarlo.');
    expect(closes()).toBe(false);
    act(() => ['a', 'b', 'c', 'd'].forEach(markSafe));
    expect(screen.queryByTestId('aviso-sin-guardar')).toBeNull();
    expect(closes()).toBe(true);
  });

  it('while it is being kept there is no band, only the question', () => {
    render(<UnsavedBand />);
    act(() => markUnsaved('a', 'file', 'saving'));
    expect(screen.queryByTestId('aviso-sin-guardar')).toBeNull();
    expect(closes()).toBe(false);
  });
});
