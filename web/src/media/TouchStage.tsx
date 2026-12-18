import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { GAP, StageGestures, type StageProps } from './stageGestures';

type Props = StageProps & {
  root: RefObject<HTMLElement>;
  /** What a neighbour looks like while it comes in. */
  preview: (at: number) => ReactNode;
  children: ReactNode;
};

/**
 * Where a viewer shows its photo. On a phone it answers as the app's: two fingers or two taps to zoom, one to
 * move around it, sideways for the next one, up or down to leave, and a tap for the bars. A mouse does none of it.
 * Its sides clip (José 17/12): the photos waiting beside it never add width that a scroll could bring into sight.
 */
export function TouchStage(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [gestures] = useState(() => new StageGestures(() => latest.current, () => ({ box: box.current, track: track.current, photo: photo.current, root: latest.current.root.current })));
  // Before it is painted: the next photo never shows where the last one was left.
  useLayoutEffect(() => {
    gestures.reset();
  }, [gestures, props.at]);
  useEffect(() => () => gestures.dispose(), [gestures]);
  const touch = window.matchMedia?.('(pointer: coarse)').matches === true;
  const beside = touch ? [props.at - 1, props.at + 1].filter((at) => at >= 0 && at < props.total) : [];
  return (
    <div ref={box} data-testid="visor-escenario" className="absolute inset-0 touch-none select-none overflow-x-clip" onPointerDown={gestures.down} onPointerMove={gestures.move} onPointerUp={gestures.up} onPointerCancel={gestures.up}>
      <div ref={track} className="absolute inset-0">
        {beside.map((at) => (
          <div key={at} aria-hidden className="pointer-events-none absolute inset-y-0 w-full" style={{ left: at < props.at ? `calc(-100% - ${GAP}px)` : `calc(100% + ${GAP}px)` }}>
            {props.preview(at)}
          </div>
        ))}
        <div ref={photo} data-testid="visor-ampliable" className="absolute inset-0">{props.children}</div>
      </div>
    </div>
  );
}
