import { View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { haloScale, LIGHT_LAYERS, LIGHT_OVERFLOW, lightLayerAt, LIVE_BARS, liveBarScale, nextLight, type LightLayer, type LightState } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { useVoiceLightDrawn, voiceBars, voiceLevel, voiceOn } from './liveVoice';

const LAYERS: readonly LightLayer[] = ['wide', 'core'];
const BAR_SLOTS = Array.from({ length: LIVE_BARS }, (_, index) => index);
const percent = (share: number) => `${share * 100}%` as const;

/** The light of each frame, on the UI thread. */
function useLight(): SharedValue<LightState> {
  const reduced = useReducedMotion();
  const light = useSharedValue<LightState>({ level: 0, shown: 0 });
  useFrameCallback((frame) => {
    light.value = nextLight(light.value, voiceLevel.value, voiceOn.value, frame.timeSincePreviousFrame ?? 0, reduced);
  });
  return light;
}

function Layer({ name, light }: { name: LightLayer; light: SharedValue<LightState> }) {
  const colors = useColores();
  const { height, stops, radius } = LIGHT_LAYERS[name];
  const style = useAnimatedStyle(() => {
    const { opacity, scaleX, scaleY } = lightLayerAt(name, light.value);
    return { opacity, transform: [{ scaleX }, { scaleY }] };
  });
  const id = `voice-light-${name}`;
  return (
    <Animated.View className="absolute bottom-0" style={[{ height: percent(height), left: percent(-LIGHT_OVERFLOW), right: percent(-LIGHT_OVERFLOW), transformOrigin: '50% 100%' }, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="100%" rx={percent(radius)} ry="100%">
            {stops.map(([offset, opacity]) => <Stop key={offset} offset={offset} stopColor={colors.badge} stopOpacity={opacity} />)}
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function Light() {
  const light = useLight();
  return (
    <View testID="luz-de-voz" pointerEvents="none" className="absolute inset-0 overflow-hidden">
      {LAYERS.map((name) => <Layer key={name} name={name} light={light} />)}
    </View>
  );
}

/** Behind the messages, over the wallpaper. Not drawn, and without a frame loop, while nobody records. */
export function VoiceLight() {
  return useVoiceLightDrawn() ? <Light /> : null;
}

function Bar({ index }: { index: number }) {
  const style = useAnimatedStyle(() => {
    const level = voiceBars.value[index] ?? -1;
    return { opacity: level < 0 ? 0 : 1, transform: [{ scaleY: liveBarScale(level) }] };
  });
  return <Animated.View className="h-[30px] w-[3px] rounded-sm bg-badge" style={style} />;
}

/** What has been said so far, a bar each 100 ms, the newest on the right. */
export function LiveWave() {
  return (
    <View testID="onda-en-vivo" className="h-[34px] min-w-0 flex-1 flex-row items-center justify-end gap-0.5 overflow-hidden">
      {BAR_SLOTS.map((index) => <Bar key={index} index={index} />)}
    </View>
  );
}

/** Behind a round button of the bar: it beats with the voice. */
export function VoiceHalo() {
  const light = useLight();
  const style = useAnimatedStyle(() => ({ transform: [{ scale: haloScale(light.value.level) }] }));
  return <Animated.View pointerEvents="none" className="absolute inset-0 rounded-full bg-badge/40" style={style} />;
}
