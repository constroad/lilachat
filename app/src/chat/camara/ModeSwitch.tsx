import { Pressable, Text, View } from 'react-native';
import { ROW } from './cameraLayout';
import { FONT_GROWTH } from './glass';

export type CameraMode = 'picture' | 'video';
const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 } as const;

/** «Foto» / «Video» under the shutter: the chosen one in a translucent pill (prototype `.cm`). */
export function ModeSwitch(props: { mode: CameraMode; onMode: (mode: CameraMode) => void }) {
  const option = (mode: CameraMode, label: string) => {
    const on = props.mode === mode;
    return (
      <Pressable testID={`modo-${mode}`} accessibilityRole="tab" accessibilityState={{ selected: on }} hitSlop={4} onPress={() => props.onMode(mode)} className={`h-full justify-center rounded-full px-5 ${on ? 'bg-white/20' : ''}`}>
        <Text maxFontSizeMultiplier={FONT_GROWTH} className="text-[15px] font-bold" style={[{ color: 'white' }, on ? null : SHADE]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" className="flex-row justify-center gap-1.5" style={{ height: ROW.modes }}>
      {option('picture', 'Foto')}
      {option('video', 'Video')}
    </View>
  );
}
