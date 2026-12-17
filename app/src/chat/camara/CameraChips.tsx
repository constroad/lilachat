import type { ReactNode } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Check, ImageOff, Mic, MicOff } from 'lucide-react-native';
import { setCameraLogo } from './cameraLogoPref';
import { DARK_TEXT, FONT_GROWTH, GLASS } from './glass';

const LOGO_CHIP_SIDE = 18;
const CHIP = 'h-9 flex-row items-center gap-1.5 rounded-full px-3';

type Props = { logoOn: boolean; logoUrl: string | null; precision: number | null; sound?: { on: boolean; onToggle: () => void } };

function ChipText({ children, dark, soft }: { children: ReactNode; dark?: boolean; soft?: boolean }) {
  return <Text numberOfLines={1} maxFontSizeMultiplier={FONT_GROWTH} className="text-[14px] font-semibold" style={{ color: dark ? DARK_TEXT : 'white', opacity: soft ? 0.8 : 1 }}>{children}</Text>;
}

/**
 * The chips under the camera's top row (designs cam-01 and cam-04): «Logo» turns the space's logo
 * on and off in the stamp, «GPS ±6 m» says how good the reading is, and in video «Sonido».
 */
export function CameraChips(props: Props) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {props.logoUrl ? (
        <Pressable testID="chip-logo" accessibilityRole="switch" accessibilityState={{ checked: props.logoOn }} hitSlop={4} onPress={() => setCameraLogo(!props.logoOn)} className={`${CHIP} ${props.logoOn ? 'bg-white' : GLASS}`}>
          <Image source={{ uri: props.logoUrl }} style={{ width: LOGO_CHIP_SIDE, height: LOGO_CHIP_SIDE, borderRadius: 4 }} />
          <ChipText dark={props.logoOn}>Logo</ChipText>
          {props.logoOn ? <Check size={15} color={DARK_TEXT} /> : null}
        </Pressable>
      ) : (
        // José 13/11: «no he visto la opción de prender o apagar el logo». A chat outside a space, or a
        // space with no logo, said nothing; now the chip says why there is none.
        <View testID="chip-sin-logo" accessibilityLabel="Este chat no tiene logo de espacio" className={`${CHIP} ${GLASS}`}>
          <ImageOff size={15} color="white" />
          <ChipText soft>Sin logo</ChipText>
        </View>
      )}
      <View testID="chip-gps" className={`${CHIP} ${GLASS}`}>
        <View className={`h-2 w-2 rounded-full ${props.precision === null ? 'bg-white/50' : 'bg-en-linea'}`} />
        <ChipText>{props.precision === null ? 'Buscando GPS…' : `GPS ±${Math.round(props.precision)} m`}</ChipText>
      </View>
      {props.sound ? (
        <Pressable testID="chip-sonido" accessibilityRole="switch" accessibilityState={{ checked: props.sound.on }} hitSlop={4} onPress={props.sound.onToggle} className={`${CHIP} ${GLASS}`}>
          {props.sound.on ? <Mic size={16} color="white" /> : <MicOff size={16} color="white" />}
          <ChipText>{props.sound.on ? 'Sonido' : 'Sin sonido'}</ChipText>
        </Pressable>
      ) : null}
    </View>
  );
}
