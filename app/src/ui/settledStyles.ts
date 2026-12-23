/**
 * Keeps Reanimated from forgetting how an animation ended (José 18/12 and 23/12: #administracion went blank
 * when «Conectando…» became connected, and stayed blank until leaving the chat).
 *
 * Every 500 ms Reanimated 4.5 hands React the final style of what settled over 1 s ago, and drops from its own
 * registry what settled over 2 s ago. The drop goes FIRST: when no tick falls between the two (the app went to
 * the background, or the JS thread was busy for over a second) the final style is dropped without React ever
 * having it, and the next render of that view draws its first style again. The conversation is born at opacity 0.
 *
 * So a tick that comes late does not collect: every mounted view declares its current style again, as the library
 * does when a view attaches, and the next ticks hand those over on time. Stopping the collection for good is NOT
 * an option: the library walks its whole registry on every event, and with it growing the app froze (ANR, emulator
 * 23/12).
 */

/** The window between «handed to React» and «dropped» is 1 s; under it, with room for a slow tick. */
export const LATE_TICK_MS = 900;

type AnimatedHandle = {
  viewDescriptors?: { has: (tag: number) => boolean; add: (descriptor: { tag: number; shadowNodeWrapper: unknown }, updater?: unknown) => void };
  styleUpdaterContainer?: unknown;
};

/** The part of Reanimated's animated component this reads. */
export type AnimatedView = {
  _animatedStyles: readonly AnimatedHandle[];
  _animatedProps: readonly AnimatedHandle[];
  _getViewInfo: () => { viewTag?: unknown; shadowNodeWrapper?: unknown };
};

/** The part of Reanimated's `PropsRegistryGarbageCollector` this touches. */
export type StyleCollector = { viewsMap: ReadonlyMap<number, unknown>; syncPropsBackToReact: () => void; registerInterval: () => void };

/** The view declares its styles again: attaching one that is already attached replaces it and runs its updater. */
export function declareAgain(view: AnimatedView): void {
  const { viewTag, shadowNodeWrapper } = view._getViewInfo();
  if (typeof viewTag !== 'number' || !shadowNodeWrapper) return;
  for (const handle of [...view._animatedStyles, ...view._animatedProps]) {
    if (handle.viewDescriptors?.has(viewTag)) handle.viewDescriptors.add({ tag: viewTag, shadowNodeWrapper }, handle.styleUpdaterContainer);
  }
}

/** Goes in before the first animated view mounts: the interval binds `syncPropsBackToReact` when it starts. */
export function guardCollector(collector: StyleCollector, clock: () => number): void {
  let lastTick = clock();
  const collect = collector.syncPropsBackToReact;
  const startInterval = collector.registerInterval;
  collector.syncPropsBackToReact = function guardedSync(this: StyleCollector) {
    const now = clock();
    const late = now - lastTick >= LATE_TICK_MS;
    lastTick = now;
    if (!late) return collect.call(this);
    for (const view of this.viewsMap.values()) declareAgain(view as AnimatedView);
  };
  collector.registerInterval = function guardedStart(this: StyleCollector) {
    lastTick = clock();
    startInterval.call(this);
  };
}
