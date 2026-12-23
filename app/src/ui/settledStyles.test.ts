import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { declareAgain, guardCollector, LATE_TICK_MS, type AnimatedView, type StyleCollector } from './settledStyles';

/**
 * The library's rule (`AnimatedPropsRegistry.cpp`): each call first drops what settled over 2 s ago, then hands
 * React what settled over 1 s ago. One view, that settled at `settledAt` and declares its style when asked.
 */
function scene(settledAt: number, guarded: boolean) {
  const state = { now: 0, registry: null as number | null, reactHas: false, everLost: false };
  const declare = () => (state.registry = state.now);
  const view: AnimatedView = {
    _animatedStyles: [{ viewDescriptors: { has: (tag) => tag === 7, add: declare }, styleUpdaterContainer: {} }],
    _animatedProps: [],
    _getViewInfo: () => ({ viewTag: 7, shadowNodeWrapper: {} }),
  };
  const collector: StyleCollector = {
    viewsMap: new Map([[7, view]]),
    registerInterval: () => undefined,
    syncPropsBackToReact: () => {
      if (state.registry !== null && state.registry < state.now - 2000) state.registry = null;
      if (state.registry !== null && state.registry < state.now - 1000) state.reactHas = true;
    },
  };
  if (guarded) guardCollector(collector, () => state.now);
  collector.registerInterval();
  state.registry = settledAt;
  return {
    state,
    run: (ticks: readonly number[]) => {
      for (const tick of ticks) {
        state.now = tick;
        collector.syncPropsBackToReact();
        // Neither React nor the registry knows the final style: a commit now draws the first one (opacity 0).
        if (state.registry === null && !state.reactHas) state.everLost = true;
      }
      return state;
    },
  };
}

describe('settled styles', () => {
  it('without the guard, a tick missed for over 1 s loses the final opacity: the blank chat', () => {
    expect(scene(600, false).run([1000, 5000]).everLost).toBe(true);
  });

  it('with the guard nothing is lost at any moment, React gets the style, and the registry empties again', () => {
    const { everLost, reactHas, registry } = scene(600, true).run([1000, 1400, 5000, 5500, 6000, 6500, 7000, 7500]);
    expect({ everLost, reactHas, registry }).toEqual({ everLost: false, reactHas: true, registry: null });
  });

  it('late once more, before React had it: still nothing is lost', () => {
    expect(scene(600, true).run([1000, 1400, 5000, 5500, 9000, 9500, 10000, 10500]).everLost).toBe(false);
  });

  it('a first tick that comes late counts from the start of the interval', () => {
    expect(scene(100, true).run([4000, 4500, 5000]).everLost).toBe(false);
  });

  it('on time, no view is asked to declare anything', () => {
    const { state, run } = scene(0, true);
    run([500, 500 + LATE_TICK_MS - 1]);
    expect(state.registry).toBe(0);
  });

  it('a view that is not attached, or has no native view yet, is left alone', () => {
    const add = vi.fn();
    const handle = { viewDescriptors: { has: () => false, add } };
    declareAgain({ _animatedStyles: [handle], _animatedProps: [], _getViewInfo: () => ({ viewTag: 7, shadowNodeWrapper: {} }) });
    declareAgain({ _animatedStyles: [{ viewDescriptors: { has: () => true, add } }], _animatedProps: [], _getViewInfo: () => ({}) });
    expect(add).not.toHaveBeenCalled();
  });

  it('the library still works the way the guard expects (an update of Reanimated must look here)', () => {
    const root = new URL('../../node_modules/react-native-reanimated/', import.meta.url);
    const read = (file: string) => readFileSync(new URL(file, root), 'utf8');
    const collector = read('src/PropsRegistryGarbageCollector.ts');
    expect(collector).toContain('this.syncPropsBackToReact.bind(this)');
    expect(collector).toContain('viewsMap: new Map<number, IAnimatedComponentInternal>()');
    expect(read('src/ViewDescriptorsSet.ts')).toContain('updater?.(true)');
    const component = read('src/createAnimatedComponent/AnimatedComponent.tsx');
    expect(component).toMatch(/style\.viewDescriptors\.add\(\s*\{\s*tag: viewTag,\s*shadowNodeWrapper,\s*\},\s*style\.styleUpdaterContainer\s*\)/);
    expect(read('Common/cpp/reanimated/NativeModules/ReanimatedModuleProxy.cpp')).toContain('currentTimestamp - 1000 /* 1 second */, currentTimestamp - 2000 /* 2 seconds */');
  });
});
