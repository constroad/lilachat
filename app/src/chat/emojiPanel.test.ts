import { describe, expect, it, vi } from 'vitest';

const timings: { target: number; reduceMotion?: string }[] = [];
vi.mock('react-native-reanimated', () => ({
  makeMutable: (value: number | boolean) => ({ value }),
  withTiming: (target: number, config?: { reduceMotion?: string }) => {
    timings.push({ target, reduceMotion: config?.reduceMotion });
    return target;
  },
  ReduceMotion: { Never: 'never' },
  Easing: { out: () => 0, cubic: 0 },
}));

vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));

const { closeEmojiPanel, fitPanelTo, isEmojiPanelOpen, openEmojiPanel, panelHeight, panelHeightIn, panelShown, rememberKeyboard, resetEmojiPanel, roomHeld, subscribeEmojiPanel } = await import('./emojiPanel');

/**
 * Plan 1, F4 (02/11): the sticker recents and the «follow the end» of the list
 * only react to the panel closing. Subscribed without a render, closing the
 * panel with a wink no longer redraws the sticker grid nor the message list.
 */
describe('subscribeEmojiPanel', () => {
  it('tells each opening and closing once', () => {
    resetEmojiPanel();
    const seen: boolean[] = [];
    const leave = subscribeEmojiPanel(() => seen.push(isEmojiPanelOpen()));
    openEmojiPanel(false);
    closeEmojiPanel(false);
    leave();
    expect(seen).toEqual([true, false]);
  });

  it('says nothing when the state does not change (a second close, a reset while closed)', () => {
    resetEmojiPanel();
    const listener = vi.fn();
    const leave = subscribeEmojiPanel(listener);
    closeEmojiPanel(false);
    resetEmojiPanel();
    leave();
    expect(listener).not.toHaveBeenCalled();
  });

  it('stops telling once left', () => {
    resetEmojiPanel();
    const listener = vi.fn();
    subscribeEmojiPanel(listener)();
    openEmojiPanel(true);
    closeEmojiPanel(true);
    expect(listener).not.toHaveBeenCalled();
  });
});

/** 16/12: turned sideways, the 340 dp panel covered the writing bar. It leaves room for the header, the bar and a line. */
describe('fitPanelTo', () => {
  it('keeps the usual height upright and lowers it sideways', () => {
    fitPanelTo(914);
    expect(panelHeight()).toBe(340);
    fitPanelTo(411);
    expect([panelHeight(), panelHeightIn(411), panelHeightIn(914)]).toEqual([221, 221, 340]);
  });

  it('turning with the panel open moves the bar and the room of the list with it', () => {
    rememberKeyboard(300, 24);
    fitPanelTo(914);
    openEmojiPanel(true);
    fitPanelTo(411);
    expect([panelShown.value, roomHeld.value]).toEqual([221, 197]);
    fitPanelTo(914);
    expect([panelShown.value, roomHeld.value]).toEqual([300, 276]);
    resetEmojiPanel();
  });

  it('never goes under a usable panel, and closed it only remembers', () => {
    fitPanelTo(300);
    expect([panelHeight(), panelShown.value]).toEqual([180, 0]);
    fitPanelTo(914);
  });
});

/** 16/12: with Android's animations off, the lift reached its value and went back to 0 in one frame, and the last message stayed behind the panel. */
describe('the conversation goes up with the panel', () => {
  it('the lift always takes its frames, also with reduced motion', () => {
    resetEmojiPanel();
    timings.length = 0;
    openEmojiPanel(false);
    expect(timings.filter((timing) => timing.reduceMotion === 'never')).toHaveLength(1);
    resetEmojiPanel();
  });
});
