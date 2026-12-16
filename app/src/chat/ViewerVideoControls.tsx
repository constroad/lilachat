import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useEvent } from 'expo';
import type { VideoPlayer, VideoView } from 'expo-video';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Maximize, Pause, Play, Volume2, VolumeX } from 'lucide-react-native';
import { nextPlaybackRate, playbackRateLabel, progressFraction, seekSecondsAt, videoTimeLabel } from './viewerChrome';
import { BOTTOM_SCRIM, VIEWER_BUTTON_CLASS } from '../ui/viewerStyle';

/** How often the bar moves while it is on screen (s); hidden, the player stops reporting. */
const TIME_UPDATE_S = 0.25;
/** Within this much of the end, «play» starts over (s). */
const AT_END_S = 0.25;

/**
 * The video's controls in the One UI viewer (José 15/12, prototype `.vplay`
 * `.vctl`): a glass play button in the middle, and at the foot the 4 px bar
 * with its 14 px knob, the time, mute, the «1×» speed and full screen. Only
 * what `expo-video` already does; the numbers come from `viewerChrome.ts`.
 * A tap on the video shows or hides them with the rest of the viewer's bars.
 */
export function ViewerVideoControls(props: { player: VideoPlayer; view: RefObject<VideoView | null>; shown: boolean; bottom: number; onTap: () => void }) {
  const { player, shown } = props;
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const togglePlay = () => {
    if (isPlaying) return player.pause();
    if (player.duration > 0 && player.currentTime >= player.duration - AT_END_S) player.currentTime = 0;
    player.play();
  };
  return (
    <View pointerEvents="box-none" className="absolute inset-0">
      <Pressable testID="visor-video-tocar" accessibilityLabel={shown ? 'Ocultar los controles' : 'Mostrar los controles'} onPress={props.onTap} className="absolute inset-0" />
      {!isPlaying || shown ? (
        <View pointerEvents="box-none" className="absolute inset-0 items-center justify-center">
          <Pressable testID="visor-video-play" accessibilityLabel={isPlaying ? 'Pausar' : 'Reproducir'} onPress={togglePlay} className="h-[72px] w-[72px] items-center justify-center rounded-full bg-white/20 active:scale-90">
            {isPlaying ? <Pause size={36} color="white" fill="white" /> : <Play size={36} color="white" fill="white" />}
          </Pressable>
        </View>
      ) : null}
      {shown ? <ControlBar player={player} view={props.view} bottom={props.bottom} /> : null}
    </View>
  );
}

/** The foot: bar, time and the three buttons. Mounted only while shown, so the time stops ticking when hidden. */
function ControlBar(props: { player: VideoPlayer; view: RefObject<VideoView | null>; bottom: number }) {
  const { player } = props;
  useEffect(() => {
    player.timeUpdateEventInterval = TIME_UPDATE_S;
    return () => {
      // Closing the viewer releases the player first: then there is nothing left to quiet.
      try {
        player.timeUpdateEventInterval = 0;
      } catch {
        // released
      }
    };
  }, [player]);
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: player.currentTime, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const { muted } = useEvent(player, 'mutedChange', { muted: player.muted });
  const { playbackRate } = useEvent(player, 'playbackRateChange', { playbackRate: player.playbackRate });
  const duration = player.duration;
  return (
    <View className="absolute inset-x-0 bottom-0 px-4 pt-6" style={{ paddingBottom: props.bottom + 12, experimental_backgroundImage: BOTTOM_SCRIM }}>
      <SeekBar fraction={progressFraction(currentTime, duration)} duration={duration} onSeek={(seconds) => (player.currentTime = seconds)} />
      <View className="flex-row items-center gap-2.5">
        <Text testID="visor-video-tiempo" className="text-[12px] text-white">{videoTimeLabel(currentTime)}</Text>
        <View className="flex-1" />
        <ControlButton testID="visor-video-silenciar" label={muted ? 'Activar el sonido' : 'Silenciar'} onPress={() => (player.muted = !muted)}>
          {muted ? <VolumeX size={22} color="white" /> : <Volume2 size={22} color="white" />}
        </ControlButton>
        <Pressable testID="visor-video-velocidad" accessibilityLabel={`Velocidad ${playbackRateLabel(playbackRate)}`} onPress={() => (player.playbackRate = nextPlaybackRate(playbackRate))} className="h-10 items-center justify-center rounded-full px-2.5 active:scale-90 active:bg-white/10">
          <Text className="text-[13px] font-extrabold text-white">{playbackRateLabel(playbackRate)}</Text>
        </Pressable>
        <ControlButton testID="visor-video-pantalla-completa" label="Pantalla completa" onPress={() => void props.view.current?.enterFullscreen()}>
          <Maximize size={21} color="white" />
        </ControlButton>
        <Text testID="visor-video-duracion" className="text-[12px] text-white">{videoTimeLabel(duration)}</Text>
      </View>
    </View>
  );
}

function ControlButton(props: { testID: string; label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.label} onPress={props.onPress} className={VIEWER_BUTTON_CLASS}>
      {props.children}
    </Pressable>
  );
}

/** 4 px track, 14 px knob; a touch or a drag along it seeks (on release, so the player does not seek every frame). */
function SeekBar(props: { fraction: number; duration: number; onSeek: (seconds: number) => void }) {
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? props.fraction;
  const fractionAt = (x: number) => progressFraction(x, width);
  const pan = Gesture.Pan()
    .runOnJS(true)
    .minDistance(0)
    .onBegin((event) => setDragging(fractionAt(event.x)))
    .onUpdate((event) => setDragging(fractionAt(event.x)))
    .onFinalize((event) => {
      setDragging(null);
      props.onSeek(seekSecondsAt({ x: event.x, width, duration: props.duration }));
    });
  return (
    <GestureDetector gesture={pan}>
      <View testID="visor-video-barra" accessibilityRole="adjustable" accessibilityLabel="Avance del video" className="justify-center py-2.5" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View className="h-1 rounded-sm bg-white/25">
          <View className="absolute inset-y-0 left-0 rounded-sm bg-white" style={{ width: `${shown * 100}%` }} />
          <View className="absolute h-3.5 w-3.5 rounded-full bg-white" style={{ top: -5, marginLeft: -7, left: `${shown * 100}%` }} />
        </View>
      </View>
    </GestureDetector>
  );
}
