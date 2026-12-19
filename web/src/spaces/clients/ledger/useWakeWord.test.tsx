import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHeyObrixChoice, useWakeWord, type WakeRecognizer, type WakeRecognizerCtor } from './useWakeWord';

/** A recognizer without a microphone: tests say what it heard. */
const made: Fake[] = [];
class Fake implements WakeRecognizer {
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: WakeRecognizer['onresult'] = null;
  onerror: WakeRecognizer['onerror'] = null;
  onend: WakeRecognizer['onend'] = null;
  starts = 0;
  aborts = 0;
  constructor() {
    made.push(this);
  }
  start() {
    this.starts += 1;
  }
  abort() {
    this.aborts += 1;
  }
  hear(transcript: string) {
    this.onresult?.({ resultIndex: 0, results: [[{ transcript }]] });
  }
}
const Ctor = Fake as unknown as WakeRecognizerCtor;
const setup = (enabled = true) => {
  const calls = { onWake: vi.fn(), onDenied: vi.fn() };
  const view = renderHook((props: { enabled: boolean }) => useWakeWord({ ...calls, enabled: props.enabled, recognizer: Ctor }), { initialProps: { enabled } });
  return { ...calls, ...view };
};

beforeEach(() => {
  made.length = 0;
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('«Hey Obrix» listener (José 18/12)', () => {
  it('listens in Peruvian Spanish, continuously, with interim results', () => {
    setup();
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ lang: 'es-PE', continuous: true, interimResults: true, starts: 1 });
  });

  it('wakes once on the wake word and stops listening', () => {
    const { onWake } = setup();
    act(() => made[0]!.hear('hey obrix'));
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(made[0]!.aborts).toBe(1);
    act(() => made[0]!.hear('hey obrix'));
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it('ignores other talk', () => {
    const { onWake } = setup();
    act(() => made[0]!.hear('hola buenas tardes'));
    expect(onWake).not.toHaveBeenCalled();
  });

  it('listens again when the browser ends it for silence', () => {
    setup();
    act(() => made[0]!.onend?.());
    act(() => vi.advanceTimersByTime(500));
    expect(made[0]!.starts).toBe(2);
  });

  it('does not listen while disabled (recording, Obrix speaking) and stops when it turns disabled or unmounts', () => {
    const off = setup(false);
    expect(made).toHaveLength(0);
    off.rerender({ enabled: true });
    expect(made).toHaveLength(1);
    off.rerender({ enabled: false });
    expect(made[0]!.aborts).toBe(1);
    off.rerender({ enabled: true });
    off.unmount();
    expect(made[1]!.aborts).toBe(1);
  });

  it('stops while the tab is hidden and returns with it', () => {
    setup();
    const state = vi.spyOn(document, 'visibilityState', 'get');
    state.mockReturnValue('hidden');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(made[0]!.aborts).toBe(1);
    state.mockReturnValue('visible');
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(made).toHaveLength(2);
    state.mockRestore();
  });

  it('reports a refused microphone instead of looping', () => {
    const { onDenied } = setup();
    act(() => made[0]!.onerror?.({ error: 'not-allowed' }));
    expect(onDenied).toHaveBeenCalledTimes(1);
    act(() => made[0]!.onend?.());
    act(() => vi.advanceTimersByTime(1000));
    expect(made[0]!.starts).toBe(1);
  });

  it('is unsupported where the browser has no recognizer', () => {
    const view = renderHook(() => useWakeWord({ enabled: true, onWake: vi.fn(), onDenied: vi.fn(), recognizer: null }));
    expect(view.result.current.supported).toBe(false);
  });
});

describe('the choice of «Hey Obrix»', () => {
  it('is off until chosen and is remembered', () => {
    const first = renderHook(() => useHeyObrixChoice());
    expect(first.result.current.on).toBe(false);
    act(() => first.result.current.choose(true));
    expect(localStorage.getItem('lilachat.heyObrix')).toBe('1');
    expect(renderHook(() => useHeyObrixChoice()).result.current.on).toBe(true);
  });
});
