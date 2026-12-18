import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CatchUpBanner } from './CatchUpBanner';

afterEach(() => vi.unstubAllGlobals());

/** The approved prototype (José 18/12): one line on offer, Lila reading with the seconds, her summary, and it leaves. */
describe('CatchUpBanner', () => {
  it('under 10 unread it is not offered', () => {
    render(<CatchUpBanner chatId="c1" jwt="t" unread={9} />);
    expect(screen.queryByTestId('banda-ponme-al-dia')).toBeNull();
  });

  it('offers, reads, summarizes only for whoever asked, and «Listo» takes it away', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ text: 'Salieron las unidades 7 y 8.' }), { status: 200 })));
    render(<CatchUpBanner chatId="c1" jwt="t" unread={18} />);
    expect(screen.getByTestId('banda-ponme-al-dia').textContent).toContain('18 sin leer');
    await act(async () => fireEvent.click(screen.getByTestId('btn-ponme-al-dia')));
    expect(screen.getByTestId('resumen-lila').textContent).toBe('Salieron las unidades 7 y 8.');
    expect(screen.getByText('Solo tú lo ves')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByTestId('btn-listo-ponme-al-dia')));
    expect(screen.queryByTestId('banda-ponme-al-dia')).toBeNull();
  });

  it('keeps the count it offered when opening reads the chat', () => {
    const { rerender } = render(<CatchUpBanner chatId="c1" jwt="t" unread={12} />);
    rerender(<CatchUpBanner chatId="c1" jwt="t" unread={0} />);
    expect(screen.getByTestId('banda-ponme-al-dia').textContent).toContain('12 sin leer');
  });

  it('the × folds it away', async () => {
    render(<CatchUpBanner chatId="c1" jwt="t" unread={12} />);
    await act(async () => fireEvent.click(screen.getByTestId('btn-cerrar-ponme-al-dia')));
    expect(screen.queryByTestId('banda-ponme-al-dia')).toBeNull();
  });
});
