import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Layers } from 'lucide-react-native';
import { MAP_LOADING_TEXT } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';

/**
 * What floats over the map on the phone (José 28/11, design ma01): the strip of layers, «Más» and
 * the floating «Capas»; nothing at the foot. A view over the map needs its own elevation on Android.
 */
export const MAP_ROUND = 'h-10 w-10 items-center justify-center rounded-full border border-outline/15 bg-surface';
export const MAP_SHADOW = { elevation: 4 } as const;

/**
 * «Capas»: the pill with the layers icon that opens what the map shows (José 30/12, as Portal's client link:
 * `LuLayers` in the brand colour, with up to three dots of the works switched on). Closed until pressed.
 */
export function LayersButton(props: { open: boolean; onToggle: () => void; /** Colours of the works switched on (`layerPillDotsOf`). */ dots?: readonly string[] }) {
  const colors = useColores();
  return (
    <Pressable testID="mapa-capas-abrir" accessibilityRole="button" accessibilityLabel="Capas" accessibilityState={{ selected: props.open }} onPress={props.onToggle} className={`h-10 flex-row items-center gap-1.5 rounded-full border px-3.5 ${props.open ? 'border-2 border-primary bg-surface' : 'border-primary/40 bg-surface'}`} style={MAP_SHADOW}>
      <Layers size={18} color={colors.primary} />
      <Text className="text-[14px] font-semibold text-primary">Capas</Text>
      {props.dots?.length ? (
        <View testID="mapa-capas-puntos" className="flex-row">
          {props.dots.map((color, index) => <View key={`${color}-${index}`} className={`h-2.5 w-2.5 rounded-full border border-surface ${index ? '-ml-1' : ''}`} style={{ backgroundColor: color }} />)}
        </View>
      ) : null}
    </Pressable>
  );
}

const PULSE_MS = 700;
const PULSE_LOW = 0.45;

/**
 * The map's skeleton while it draws (APK 01/12: a flat slate block read as broken): the plan's colour
 * breathing slowly, «Cargando mapa…» small in the middle. Unmounted as soon as the map has drawn.
 */
export function MapLoading() {
  const colors = useColores();
  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const breathe = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: PULSE_LOW, duration: PULSE_MS, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: PULSE_MS, useNativeDriver: true }),
    ]));
    breathe.start();
    return () => {
      breathe.stop();
    };
  }, [pulse]);
  return (
    <View testID="mapa-cargando" pointerEvents="none" className="absolute inset-0 items-center justify-center bg-surface">
      <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: pulse, backgroundColor: colors['surface-variant'] }} />
      <Text className="text-[12px] text-on-surface-variant">{MAP_LOADING_TEXT}</Text>
    </View>
  );
}
