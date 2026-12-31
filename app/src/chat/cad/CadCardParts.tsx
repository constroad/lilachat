import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { File } from 'lucide-react-native';
import { cadPreviewTextOf, type CadThumbState } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useTema } from '../../ui/tema';
import type { CadCardInks } from './cadCardInks';

/**
 * The pieces of the CAD card, design A (José 30/12, prototype `cad-card-v2`): the 16:10 preview with its three states,
 * the file's document glyph and the «Más opciones» sheet.
 */
export type CadCardAction = { id: string; label: string; icon: ReactNode; onPress: () => void };

const ASPECT = 16 / 10;
const SHIMMER_MS = 1500;
/** The shimmer's band, as a share of the preview's width. */
const SHIMMER_BAND = 0.6;
const SHIMMER_PEAK = 0.07;

/** The light sweeping over the preview while the server draws it; still with reduced motion. */
function Shimmer({ width, color }: { width: number; color: string }) {
  const reduced = useReducedMotion();
  const band = Math.round(width * SHIMMER_BAND);
  const offset = useSharedValue(-band);
  useEffect(() => {
    if (reduced) return;
    offset.value = withRepeat(withTiming(width, { duration: SHIMMER_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(offset);
  }, [reduced, width, offset]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, bottom: 0, width: band }, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="cad-shimmer" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.5" stopColor={color} stopOpacity={SHIMMER_PEAK} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cad-shimmer)" />
      </Svg>
    </Animated.View>
  );
}

function PreviewBody({ state, width }: { state: CadThumbState; width: number }) {
  const { oscuro, colores } = useTema();
  const size = { width, height: Math.round(width / ASPECT) };
  if (state.state === 'ready') {
    const picture = (oscuro ? state.thumb.dark : state.thumb.light) ?? state.thumb.dark ?? state.thumb.light ?? '';
    return <Image testID="plano-tarjeta-vista" source={{ uri: picture }} style={size} contentFit="cover" transition={160} />;
  }
  const preparing = state.state === 'loading';
  return (
    <View testID={preparing ? 'plano-tarjeta-preparando' : 'plano-tarjeta-sin-vista'} style={size} className={`items-center justify-center ${preparing ? 'flex-row gap-2' : 'gap-1.5'}`}>
      {preparing ? <Shimmer width={width} color={colores['on-surface']} /> : null}
      {preparing ? <ActivityIndicator size="small" color={colores['on-surface-variant']} /> : <File size={28} strokeWidth={1.6} color={colores['on-surface-variant']} />}
      <Text className="text-[13px] font-semibold text-on-surface-variant">{cadPreviewTextOf(state.state)}</Text>
    </View>
  );
}

/** Rounded 16, 16:10, the plan on its paper and a 1 px line inside the edge. */
export function CadPreview({ state, width }: { state: CadThumbState; width: number }) {
  return (
    <View className="overflow-hidden rounded-2xl bg-surface-variant">
      <PreviewBody state={state} width={width} />
      <View pointerEvents="none" className="absolute inset-0 rounded-2xl border border-outline/15" />
    </View>
  );
}

const SHEET_PATH = 'M6 0h16l12 12v22a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z';
const FOLD_PATH = 'M22 0v8a4 4 0 0 0 4 4h8z';

/** A document with a folded corner and the file's type inside, as WhatsApp's. */
export function CadDocGlyph({ extension, inks, testID }: { extension: string; inks: CadCardInks; testID?: string }) {
  const { colores } = useTema();
  const ink = colores[inks.glyph.color];
  return (
    <View className="h-10 w-[34px]">
      <Svg width={34} height={40} viewBox="0 0 34 40">
        <Path d={SHEET_PATH} fill={ink} fillOpacity={inks.glyph.sheet} />
        <Path d={FOLD_PATH} fill={ink} fillOpacity={inks.glyph.fold} />
      </Svg>
      <Text testID={testID} className={`absolute bottom-[7px] left-0 right-0 text-center text-[9px] font-extrabold tracking-wide ${inks.glyph.label}`}>{extension.toUpperCase()}</Text>
    </View>
  );
}

/** «Más opciones»: the file on top, then only what the app can do with it here. */
export function CadActionsSheet(props: { open: boolean; head: { name: string; meta: string; extension: string; inks: CadCardInks }; actions: CadCardAction[]; onClose: () => void }) {
  const { head } = props;
  return (
    <Sheet fullWindow visible={props.open} onClose={props.onClose} testID="plano-tarjeta-opciones" className="px-3" dragArea="handle">
      <View className="mb-1.5 flex-row items-center gap-3 border-b border-outline/15 px-3 pb-3 pt-2">
        <CadDocGlyph extension={head.extension} inks={head.inks} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[15px] font-bold text-on-surface">{head.name}</Text>
          <Text numberOfLines={1} className="text-[12.5px] text-on-surface-variant">{head.meta}</Text>
        </View>
      </View>
      {props.actions.map((action) => (
        <Pressable key={action.id} testID={`plano-tarjeta-${action.id}`} accessibilityRole="button" onPress={() => (props.onClose(), action.onPress())} className="min-h-[52px] flex-row items-center gap-3.5 rounded-[14px] px-3 active:bg-on-surface/5">
          {action.icon}
          <Text className="text-[15px] font-semibold text-on-surface">{action.label}</Text>
        </Pressable>
      ))}
    </Sheet>
  );
}
