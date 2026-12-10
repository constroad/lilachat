import { useRef, type RefObject } from 'react';
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { ThreadListEnd, type ScrollMeasure } from './threadListEnd';

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

const measureOf = ({ nativeEvent }: ScrollEvent): ScrollMeasure => ({
  offset: nativeEvent.contentOffset.y,
  viewport: nativeEvent.layoutMeasurement.height,
  content: nativeEvent.contentSize.height,
});

/** Keeps a thread's list at its end until the person moves it (`ThreadListEnd`). */
export function useThreadListEnd<Row>(list: RefObject<FlatList<Row> | null>) {
  const end = useRef(new ThreadListEnd()).current;
  return {
    stick: () => end.stick(),
    /** Something of mine went out: to the end, once its row exists. */
    goToEnd: (delayMs: number) => {
      end.stick();
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), delayMs);
    },
    /**
     * The content changed its height. One frame later, as in the chat: in the
     * same event the list does not have the new height yet, and the thread
     * opened at its top (emulator, 10/12).
     */
    follow: () => {
      requestAnimationFrame(() => {
        if (end.follows()) list.current?.scrollToEnd({ animated: false });
      });
    },
    gestures: {
      onScrollBeginDrag: () => end.startDrag(),
      onScrollEndDrag: (event: ScrollEvent) => end.endDrag(measureOf(event), event.nativeEvent.velocity?.y ?? 0),
      onMomentumScrollEnd: (event: ScrollEvent) => end.endMove(measureOf(event)),
    },
  };
}
