import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LOGO } from '@lilachat/shared';
import { ObrixMark } from './ObrixMark';
import { BootSplash } from './BootSplash';

const reducedMotion = (on: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ObrixMark (José 15/12/2026: the logo draws itself, like Kasalia)', () => {
  it('static by default: the tile, three blocks and the accent, nothing traced', () => {
    const { container } = render(<ObrixMark size={40} />);
    expect(container.querySelectorAll('rect')).toHaveLength(1 + LOGO.blocks.length + 1);
    expect(container.querySelectorAll('path')).toHaveLength(0);
    expect(container.querySelector('[style*="animation"]')).toBeNull();
  });

  it('with draw: each block is traced, then filled, and the accent appears last', () => {
    reducedMotion(false);
    const { container } = render(<ObrixMark size={40} draw />);
    const traces = [...container.querySelectorAll('path')];
    expect(traces).toHaveLength(LOGO.blocks.length);
    for (const trace of traces) expect(trace.getAttribute('style')).toContain('obrix-draw');
    const accent = [...container.querySelectorAll('rect')].at(-1)!;
    expect(accent.getAttribute('style')).toContain('obrix-pop');
  });

  it('with reduced motion it is the finished logo from the first frame', () => {
    reducedMotion(true);
    const { container } = render(<ObrixMark size={40} draw pulse />);
    expect(container.querySelectorAll('path')).toHaveLength(0);
    expect(container.querySelector('[style*="animation"]')).toBeNull();
  });

  it('the loading splash draws the mark and pulses a few times, never forever', () => {
    reducedMotion(false);
    render(<BootSplash />);
    const mark = screen.getByRole('img', { name: 'Obrix' });
    expect(mark.getAttribute('style')).toMatch(/obrix-pulse [^;]* 3(;|$)/);
    expect(mark.getAttribute('style')).not.toContain('infinite');
  });
});

describe('ObrixMark in the header (José 15/12: «¿por qué no veo la animación cuando recargo?»)', () => {
  it('draws on the first header of the page load and is static on every later one', async () => {
    reducedMotion(false);
    const { resetOpeningDrawForTests } = await import('@lilachat/shared');
    resetOpeningDrawForTests();
    const first = render(<ObrixMark size={30} draw="opening" />);
    expect(first.container.querySelectorAll('path')).toHaveLength(LOGO.blocks.length);
    first.unmount();
    const again = render(<ObrixMark size={30} draw="opening" />);
    expect(again.container.querySelectorAll('path')).toHaveLength(0);
  });
});
