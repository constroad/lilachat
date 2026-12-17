import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LOGO } from '@lilachat/shared';
import { ObrixMark } from './ObrixMark';
import { noteBootMark } from './bootMarkAge';
import { BootSplash } from './BootSplash';

const reducedMotion = (on: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const moving = (container: HTMLElement, name: string) => [...container.querySelectorAll('[style*="animation"]')].filter((one) => one.getAttribute('style')!.includes(name)).length;

describe('ObrixMark (José 17/12/2026: two pieces that fit)', () => {
  it('static by default: the tile and the two pieces', () => {
    const { container } = render(<ObrixMark size={40} />);
    expect(container.querySelectorAll('rect')).toHaveLength(1);
    expect([...container.querySelectorAll('path')].map((path) => path.getAttribute('d'))).toEqual([...LOGO.pieces]);
    expect(container.querySelector('[style*="animation"]')).toBeNull();
  });

  it('with draw they come in and stay; it waits only when asked', () => {
    reducedMotion(false);
    const { container } = render(<ObrixMark size={40} draw />);
    expect([moving(container, 'obrix-enter'), moving(container, 'obrix-turn')]).toEqual([2, 0]);
  });

  it('with reduced motion it is the finished logo from the first frame', () => {
    reducedMotion(true);
    const { container } = render(<ObrixMark size={40} draw waits />);
    expect(container.querySelector('[style*="animation"]')).toBeNull();
  });

  it('the loading screen goes on from the page\'s own mark, without its tile and never forever', () => {
    reducedMotion(false);
    const { container } = render(<BootSplash />);
    expect(screen.getByRole('img', { name: 'Obrix' })).toBeInTheDocument();
    expect(container.querySelectorAll('rect')).toHaveLength(0);
    expect([moving(container, 'obrix-enter'), moving(container, 'obrix-part'), moving(container, 'obrix-turn')]).toEqual([2, 2, 1]);
    expect(container.innerHTML).not.toContain('infinite');
    cleanup();
    document.body.innerHTML = '<div class="obrix-boot"><svg><path /></svg></div>';
    Object.assign(document.querySelector('path')!, { getAnimations: () => [{ currentTime: 1500 }] });
    noteBootMark();
    const again = render(<BootSplash />);
    expect(again.container.innerHTML).toMatch(/obrix-enter 600ms [^ ]+ -15\d\dms both/);
  });
});

describe('ObrixMark in the header (José 15/12: «¿por qué no veo la animación cuando recargo?»)', () => {
  it('moves on the first header of the page load and is static on every later one', async () => {
    reducedMotion(false);
    const { resetOpeningDrawForTests } = await import('@lilachat/shared');
    resetOpeningDrawForTests();
    const first = render(<ObrixMark size={30} draw="opening" />);
    expect(moving(first.container, 'obrix-enter')).toBe(2);
    first.unmount();
    const again = render(<ObrixMark size={30} draw="opening" />);
    expect(moving(again.container, 'obrix-enter')).toBe(0);
  });
});

describe('ObrixMark answers on the way in (José 16/12, prototype v9)', () => {
  const hops = (container: HTMLElement) => [...container.querySelectorAll('[data-piece]')].map((piece) => (piece.getAttribute('style') ?? '').includes('obrix-hop'));

  it('lets two waves go and a digit jumps its piece; erasing jumps nothing', () => {
    reducedMotion(false);
    const { container, rerender } = render(<ObrixMark size={72} draw answer={{ digits: 0 }} />);
    expect(container.querySelectorAll('[data-wave]')).toHaveLength(2);
    expect(hops(container)).toEqual([false, false]);
    rerender(<ObrixMark size={72} draw answer={{ digits: 1 }} />);
    expect(hops(container)).toEqual([true, false]);
    rerender(<ObrixMark size={72} draw answer={{ digits: 2 }} />);
    expect(hops(container)).toEqual([false, true]);
    rerender(<ObrixMark size={72} draw answer={{ digits: 1 }} />);
    expect(hops(container)).toEqual([false, false]);
  });

  it('while it validates the pieces turn, and stop with the answer', () => {
    reducedMotion(false);
    const { container, rerender } = render(<ObrixMark size={72} draw answer={{ digits: 6, busy: true }} />);
    expect(moving(container, 'obrix-turn')).toBe(1);
    expect(container.innerHTML).not.toContain('infinite');
    rerender(<ObrixMark size={72} draw answer={{ digits: 6, failed: true }} />);
    expect(moving(container, 'obrix-turn')).toBe(0);
    expect(container.querySelector('[style*="obrix-shake"]')).not.toBeNull();
  });

  it('with reduced motion nothing waves, jumps, turns or shakes', () => {
    reducedMotion(true);
    const { container } = render(<ObrixMark size={72} draw answer={{ digits: 6, busy: true, failed: true }} />);
    expect(container.querySelector('[style*="animation"]')).toBeNull();
    expect(container.querySelectorAll('[data-wave]')).toHaveLength(0);
  });
});
