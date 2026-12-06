import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { VideoPlayer } from 'expo-video';
import { stickerLinkFrameUrl, type LinkTrim, type StickerLinkPreview } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { formatMinutes } from './stickerLinkFlow';
import { filmstripTimes, fullBarRatio, trimAtBarTap, trimOnStrip, zoomMarks } from './linkTrimLayout';
import { resizeTrim, slideTrim } from './videoStickerTrim';
import { usePlayheadMs } from './useLinkPreview';

const STRIP_HEIGHT = 56;
const FRAMES = 10;
const HANDLE_TOUCH = 28;
const HANDLE_BAR = 12;
const BAR_TOUCH = 32;

type Drag = 'move' | 'start' | 'end';
type Latest = { trim: LinkTrim; zoom: LinkTrim; width: number; videoMs: number; onChange: (trim: LinkTrim) => void; onCommit: (trim: LinkTrim) => void };

/** A finger on the trim (slides it) or on a handle (stretches it), measured against the filmstrip's 20 s. */
function useStripDrag(kind: Drag, latest: MutableRefObject<Latest>) {
  return useMemo(() => {
    let origin: LinkTrim | null = null;
    const moved = (dx: number): LinkTrim => {
      const { width, videoMs, trim, zoom } = latest.current;
      const from = origin ?? trim;
      const delta = width > 0 ? (dx / width) * (zoom.endMs - zoom.startMs) : 0;
      return kind === 'move' ? slideTrim(from, delta, videoMs) : resizeTrim(from, kind, delta, videoMs);
    };
    const finish = (dx: number) => {
      latest.current.onCommit(moved(dx));
      origin = null;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        origin = latest.current.trim;
      },
      onPanResponderMove: (_event, gesture) => latest.current.onChange(moved(gesture.dx)),
      onPanResponderRelease: (_event, gesture) => finish(gesture.dx),
      onPanResponderTerminate: (_event, gesture) => finish(gesture.dx),
    }).panHandlers;
  }, [kind, latest]);
}

/**
 * The two-level timeline of «Recortar» (design sl-07): the whole video's bar
 * with where the trim is (a tap moves it there), then ~20 s of filmstrip with
 * the trim, its two handles and the playhead.
 */
export function LinkTrimTimeline(props: { preview: StickerLinkPreview; trim: LinkTrim; zoom: LinkTrim; player: VideoPlayer; onChange: (trim: LinkTrim) => void; onCommit: (trim: LinkTrim) => void }) {
  const { preview, trim, zoom } = props;
  return (
    <View className="gap-4">
      <FullBar preview={preview} trim={trim} onCommit={props.onCommit} />
      <View className="gap-1.5">
        <View className="flex-row justify-between px-1">
          {zoomMarks(zoom, preview.offsetMs).map((mark, index) => (
            <Text key={index} className="text-[13px] font-bold text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{mark}</Text>
          ))}
        </View>
        <Filmstrip {...props} />
      </View>
    </View>
  );
}

function FullBar(props: { preview: StickerLinkPreview; trim: LinkTrim; onCommit: (trim: LinkTrim) => void }) {
  const [width, setWidth] = useState(0);
  const ratio = fullBarRatio(props.trim, props.preview);
  return (
    <View className="flex-row items-center gap-2.5">
      <Text className="text-[13px] font-bold text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>0:00</Text>
      <Pressable
        testID="barra-video-entero"
        accessibilityLabel="Mover el tramo a otra parte del video"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => width > 0 && props.onCommit(trimAtBarTap(event.nativeEvent.locationX / width, props.trim, props.preview))}
        className="flex-1 justify-center"
        style={{ height: BAR_TOUCH }}
      >
        <View className="h-2 overflow-hidden rounded-full bg-surface-variant">
          <View className="absolute bottom-0 top-0 w-2.5 rounded-full bg-primary" style={{ left: Math.max(0, ratio * width - 5) }} />
        </View>
      </Pressable>
      <Text className="text-[13px] font-bold text-on-surface-variant" style={{ fontVariant: ['tabular-nums'] }}>{formatMinutes(props.preview.totalMs)}</Text>
    </View>
  );
}

function Filmstrip(props: { preview: StickerLinkPreview; trim: LinkTrim; zoom: LinkTrim; player: VideoPlayer; onChange: (trim: LinkTrim) => void; onCommit: (trim: LinkTrim) => void }) {
  const [width, setWidth] = useState(0);
  const latest = useRef<Latest>({ trim: props.trim, zoom: props.zoom, width, videoMs: props.preview.durationMs, onChange: props.onChange, onCommit: props.onCommit });
  latest.current = { trim: props.trim, zoom: props.zoom, width, videoMs: props.preview.durationMs, onChange: props.onChange, onCommit: props.onCommit };
  const move = useStripDrag('move', latest);
  const start = useStripDrag('start', latest);
  const end = useStripDrag('end', latest);
  const frame = trimOnStrip(props.trim, props.zoom, width);
  const frameWidth = width / FRAMES;
  const sources = useMemo(
    () => filmstripTimes(props.zoom, FRAMES).map((atMs) => ({ uri: `${BASE_URL}${stickerLinkFrameUrl(props.preview.framesUrl, atMs, props.preview.durationMs)}` })),
    [props.zoom, props.preview.framesUrl, props.preview.durationMs],
  );
  return (
    <View testID="tira-sticker-enlace" className="overflow-visible" style={{ height: STRIP_HEIGHT }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View className="absolute inset-0 flex-row overflow-hidden rounded-xl border-[1.5px] border-outline/30 bg-surface-variant">
        {sources.map((source) => (
          <Image key={source.uri} source={source} recyclingKey={source.uri} style={{ width: frameWidth, height: STRIP_HEIGHT }} contentFit="cover" />
        ))}
      </View>
      <View {...move} testID="tramo-sticker-enlace" accessibilityLabel="Mover el tramo" className="absolute rounded-lg border-[3px] border-primary" style={{ left: frame.left, width: frame.width, top: 0, bottom: 0 }} />
      <Handle testID="asa-inicio-sticker-enlace" label="Mover el inicio" center={frame.left} handlers={start} />
      <Handle testID="asa-fin-sticker-enlace" label="Mover el final" center={frame.left + frame.width} handlers={end} />
      <Playhead player={props.player} zoom={props.zoom} width={width} />
    </View>
  );
}

function Handle(props: { testID: string; label: string; center: number; handlers: ReturnType<typeof useStripDrag> }) {
  return (
    <View {...props.handlers} testID={props.testID} accessibilityLabel={props.label} className="absolute items-center justify-center" style={{ left: props.center - HANDLE_TOUCH / 2, width: HANDLE_TOUCH, top: 0, bottom: 0 }}>
      <View className="items-center justify-center rounded bg-primary" style={{ width: HANDLE_BAR, height: STRIP_HEIGHT }}>
        <View className="rounded-full bg-on-primary" style={{ width: 2, height: 20 }} />
      </View>
    </View>
  );
}

/** The white line of where the preview is playing; only it re-renders ten times a second. */
function Playhead(props: { player: VideoPlayer; zoom: LinkTrim; width: number }) {
  const atMs = usePlayheadMs(props.player);
  const span = props.zoom.endMs - props.zoom.startMs;
  if (span <= 0 || atMs < props.zoom.startMs || atMs > props.zoom.endMs) return null;
  return <View pointerEvents="none" className="absolute bottom-0 top-0 w-0.5 bg-white" style={{ left: ((atMs - props.zoom.startMs) / span) * props.width }} />;
}
