import { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Eye } from 'lucide-react-native';
import { MAP_LOADING_TEXT } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';

/**
 * What floats over the map on the phone (José 28/11, design ma01): the strip of layers, «Más» and
 * the floating «Ver»; nothing at the foot. A view over the map needs its own elevation on Android.
 */
export const MAP_ROUND = 'h-10 w-10 items-center justify-center rounded-full border border-outline/15 bg-surface';
export const MAP_SHADOW = { elevation: 4 } as const;

/**
 * «Ver»: the floating eye button that opens what the map shows (José 28/11: closed until pressed),
 * with its word so nobody has to guess the icon.
 */
export function LayersButton(props: { open: boolean; onToggle: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="mapa-capas-abrir" accessibilityRole="button" accessibilityLabel="Ver" accessibilityState={{ selected: props.open }} onPress={props.onToggle} className={`h-10 flex-row items-center gap-1.5 rounded-full border px-3.5 ${props.open ? 'border-primary/40 bg-primary/10' : 'border-outline/15 bg-surface'}`} style={MAP_SHADOW}>
      <Eye size={18} color={props.open ? colors.primary : colors['on-surface']} />
      <Text className={`text-[14px] font-semibold ${props.open ? 'text-primary' : 'text-on-surface'}`}>Ver</Text>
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
