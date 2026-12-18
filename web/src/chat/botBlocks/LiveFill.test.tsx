import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { BotBlock } from '@lilachat/shared';
import { BotBlocksView } from './BotBlocksView';
import { LiveCardKey } from './liveCard';

const bar = (value: number): BotBlock[] => [{ type: 'progress', label: 'm³ despachados', value, max: 20, tone: 'info' }];
const tank = (level: number): BotBlock[] => [{ type: 'tank', items: [{ name: 'Tanque 1', value: `${level * 100} %`, level, tone: 'info' }] }];
const card = (blocks: BotBlock[], key: string | null = 'c1:7', detail = false) => (
  <LiveCardKey.Provider value={key}>
    <BotBlocksView blocks={blocks} detail={detail} />
  </LiveCardKey.Provider>
);

describe('a card that changes live (José 17/12)', () => {
  const animate = vi.fn((_frames: Keyframe[], _options?: KeyframeAnimationOptions) => ({ cancel: vi.fn() }));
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
