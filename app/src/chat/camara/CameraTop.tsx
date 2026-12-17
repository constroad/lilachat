import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Zap, ZapOff } from 'lucide-react-native';
import { FLASH_LABEL, type FlashMode } from './flash';
import { CAMERA_TOP_SCRIM, FONT_GROWTH, GLASS, RECORD_RED } from './glass';

type Props = { title: string; /** Null: nothing to light (a shot under review). */ flash: FlashMode | null; /** What the side column takes. */ right: number; top: number; recording: string | null; onFlash: () => void; children?: ReactNode };

/** What is asked (or the recording clock) and the flash, with the chips under them. No ✕: «Cancelar» closes. */
export function CameraTop(props: Props) {
  return (
    <View pointerEvents="box-none" className="absolute left-0 top-0 gap-2 px-4 pb-6" style={{ paddingTop: props.top + 8, right: props.right, experimental_backgroundImage: CAMERA_TOP_SCRIM }}>
      <View className="flex-row items-center justify-between gap-2.5">
        {props.recording ? (
          <View testID="reloj-de-video" className={`h-11 flex-row items-center gap-2 rounded-full px-4 ${GLASS}`}>
            <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: RECORD_RED }} />
            <Text maxFontSizeMultiplier={FONT_GROWTH} className="text-[15px] font-bold" style={{ color: 'white', fontVariant: ['tabular-nums'] }}>{props.recording}</Text>
          </View>
        ) : (
          <View className={`h-11 shrink justify-center rounded-full px-4 ${GLASS}`}>
            <Text testID="titulo-de-camara" numberOfLines={1} maxFontSizeMultiplier={FONT_GROWTH} className="text-[15px] font-semibold" style={{ color: 'white' }}>{props.title}</Text>
          </View>
        )}
        {props.flash === null ? null : (
          <Pressable testID="btn-flash" accessibilityRole="button" accessibilityLabel={`Flash: ${FLASH_LABEL[props.flash]}`} hitSlop={4} onPress={props.onFlash} className={`h-11 flex-row items-center gap-1 rounded-full px-3.5 ${GLASS}`}>
            {props.flash === 'off' ? <ZapOff size={20} color="white" /> : <Zap size={20} color="white" />}
            <Text maxFontSizeMultiplier={FONT_GROWTH} className="text-[13px] font-semibold" style={{ color: 'white' }}>{FLASH_LABEL[props.flash]}</Text>
          </Pressable>
        )}
      </View>
      {props.children}
    </View>
  );
}
