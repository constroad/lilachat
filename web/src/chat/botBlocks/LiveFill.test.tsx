import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { BotBlock } from '@lilachat/shared';
import { BotBlocksView } from './BotBlocksView';
import { LIVE_FILL_MS, LIVE_STAGGER_MS } from '@lilachat/shared';
import { LiveCardKey, LiveEntryKey } from './liveCard';

const bar = (value: number): BotBlock[] => [{ type: 'progress', label: 'm³ despachados', value, max: 20, tone: 'info' }];
const tank = (level: number): BotBlock[] => [{ type: 'tank', items: [{ name: 'Tanque 1', value: `${level * 100} %`, level, tone: 'info' }] }];
const card = (blocks: BotBlock[], key: string | null = 'c1:7', detail = false) => (
  <LiveCardKey.Provider value={key}>
    <BotBlocksView blocks={blocks} detail={detail} />
  </LiveCardKey.Provider>
);

const animate = vi.fn((_frames: Keyframe[], _options?: KeyframeAnimationOptions) => ({ cancel: vi.fn() }));
const appearing = (blocks: BotBlock[], key: string) => (
  <LiveEntryKey.Provider value={key}>
    <BotBlocksView blocks={blocks} />
  </LiveEntryKey.Provider>
);
const tanks: BotBlock[] = [{ type: 'tank', items: [
  { name: 'A', value: '80 %', level: 0.8, tone: 'ok', status: 'Saludable' },
  { name: 'B', value: '10 %', level: 0.1, tone: 'error', status: 'Bajo el mínimo' },
] }];

describe('a card that appears (José 18/12: «dónde están las animaciones en las tarjetas»)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'));
    animate.mockClear();
    Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true, writable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate');
    vi.useRealTimers();
  });

  it('its tanks fill from empty one after the other, and the verdict fades in after the fill', () => {
    render(appearing(tanks, 'e1:3'));
    const fills = animate.mock.calls.filter(([frames]) => 'transform' in frames[0]!);
    expect(fills.map(([frames]) => frames)).toEqual([[{ transform: 'scaleY(0)' }, { transform: 'scaleY(0.8)' }], [{ transform: 'scaleY(0)' }, { transform: 'scaleY(0.1)' }]]);
    expect(fills.map(([, options]) => options?.delay)).toEqual([0, LIVE_STAGGER_MS]);
    const fades = animate.mock.calls.filter(([frames]) => 'opacity' in frames[0]!);
    expect(fades.map(([, options]) => options?.delay)).toEqual([LIVE_FILL_MS, LIVE_STAGGER_MS + LIVE_FILL_MS]);
  });

  it('its m³ bar grows from zero', () => {
    vi.setSystemTime(new Date('2026-12-18T12:01:00Z'));
    render(appearing(bar(5), 'e1:4'));
    expect(animate.mock.calls[0]![0]).toEqual([{ width: '0%' }, { width: '25%' }]);
  });

  it('never again for that card: a re-render or scrolling back shows it as it is', () => {
    vi.setSystemTime(new Date('2026-12-18T12:02:00Z'));
    const view = render(appearing(tanks, 'e1:5'));
    const once = animate.mock.calls.length;
    view.rerender(appearing(tanks, 'e1:5'));
    view.unmount();
    vi.setSystemTime(new Date('2026-12-18T12:02:05Z'));
    render(appearing(tanks, 'e1:5'));
    expect(animate).toHaveBeenCalledTimes(once);
  });
});

describe('a card that changes live (José 17/12)', () => {
  const unused = vi.fn((_frames: Keyframe[], _options?: KeyframeAnimationOptions) => ({ cancel: vi.fn() }));
  beforeEach(() => {
    animate.mockClear();
    Object.defineProperty(Element.prototype, 'animate', { value: animate, configurable: true, writable: true });
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate');
  });

  it('the m³ bar goes from the old value to the new one, once; the number is the real one at once', () => {
    const view = render(card(bar(5)));
    expect(animate).not.toHaveBeenCalled();
    view.rerender(card(bar(8)));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]![0]).toEqual([{ width: '25%' }, { width: '40%' }]);
    expect(view.getByText('8')).toBeInTheDocument();
    view.rerender(card(bar(8)));
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('a tank\'s liquid goes down too', () => {
    const view = render(card(tank(0.8)));
    view.rerender(card(tank(0.5)));
    expect(animate.mock.calls[0]![0]).toEqual([{ transform: 'scaleY(0.8)' }, { transform: 'scaleY(0.5)' }]);
  });

  it('nothing moves without a card of the conversation (an answer only for me, a thread) nor in its detail', () => {
    const only = render(card(bar(5), null));
    only.rerender(card(bar(9), null));
    const detail = render(card(bar(5), 'c1:7', true));
    detail.rerender(card(bar(9), 'c1:7', true));
    expect(animate).not.toHaveBeenCalled();
  });

  it('another card shown in the same place starts as it is', () => {
    const view = render(card(bar(5), 'c1:7'));
    view.rerender(card(bar(9), 'c1:8'));
    expect(animate).not.toHaveBeenCalled();
  });
});
