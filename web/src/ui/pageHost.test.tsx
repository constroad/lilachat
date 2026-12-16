import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Overlay } from './Overlay';
import { PageHostContext, type PageHost } from './pageHost';

const show = (host: PageHost, tab: boolean) =>
  render(<PageHostContext.Provider value={host}><Overlay look="page" tab={tab} title="Llamadas" onClose={() => undefined}>Hoy</Overlay></PageHostContext.Provider>);

afterEach(cleanup);

/** José 16/12, the prototype: the shell's pages live in the list's column, and on a phone the bar stays. */
describe('where a page goes', () => {
  it('on a computer, inside the list\'s column: a tab has no close button, another page has its arrow', () => {
    const column = document.body.appendChild(document.createElement('div'));
    show({ column, bar: null }, true);
    expect(column).toContainElement(screen.getByTestId('overlay'));
    expect(screen.queryByTestId('btn-cerrar-overlay')).toBeNull();
    cleanup();
    show({ column, bar: null }, false);
    expect(column).toContainElement(screen.getByTestId('btn-cerrar-overlay'));
    column.remove();
  });

  it('on a phone, over the window with the bar under a tab, and no bar under another page', () => {
    const bar = <nav data-testid="bar" />;
    show({ column: null, bar }, true);
    expect(screen.getByTestId('overlay')).toContainElement(screen.getByTestId('bar'));
    cleanup();
    show({ column: null, bar }, false);
    expect(screen.queryByTestId('bar')).toBeNull();
    expect(screen.getByTestId('btn-cerrar-overlay')).toBeTruthy();
  });
});
