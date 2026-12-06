import { PanResponder } from 'react-native';
import type { TrimWindow } from './videoStickerTrim';

/** What a drag on a trim strip reads when it lands and tells while it moves (the latest props, through a ref). */
/** The touch handlers a strip spreads on its window or handle. */
export type TrimPanHandlers = ReturnType<typeof PanResponder.create>['panHandlers'];

export type TrimPanTarget = { trim: TrimWindow; onChange: (trim: TrimWindow) => void; onCommit: (trim: TrimWindow) => void };

/**
 * One finger on a trim strip (the gallery clip editor's and the link's,
 * José 26/11 and 06/12): it keeps the trim it landed on, follows the finger
 * with `onChange` and lets go with `onCommit`. The scroll behind does not
 * steal it. `moved` says where the trim goes for a finger `dx` px away.
 */
export function trimPanHandlers(target: () => TrimPanTarget, moved: (origin: TrimWindow, dx: number) => TrimWindow): TrimPanHandlers {
  let origin: TrimWindow | null = null;
  const at = (dx: number) => moved(origin ?? target().trim, dx);
  const finish = (dx: number) => {
    target().onCommit(at(dx));
    origin = null;
  };
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      origin = target().trim;
    },
    onPanResponderMove: (_event, gesture) => target().onChange(at(gesture.dx)),
    onPanResponderRelease: (_event, gesture) => finish(gesture.dx),
    onPanResponderTerminate: (_event, gesture) => finish(gesture.dx),
  }).panHandlers;
}
