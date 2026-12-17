import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { Check } from 'lucide-react-native';
import { ROW, type CameraLayout, type Insets } from './cameraLayout';
import { CAMERA_BOTTOM_SCRIM, DARK_TEXT, FONT_GROWTH, GLASS } from './glass';

/** Where the controls sit, over the picture: at the bottom, or in the right column when the phone is held sideways. */
export function CameraPanel(props: { testID?: string; layout: CameraLayout; insets: Insets; onHeight?: (height: number) => void; children: ReactNode }) {
  const { layout, insets, onHeight } = props;
  const place = layout.landscape
    ? { top: 0, width: layout.panelWidth + insets.right, paddingRight: insets.right, justifyContent: 'center' as const }
    : { left: 0, experimental_backgroundImage: CAMERA_BOTTOM_SCRIM };
  return (
    <View testID={props.testID} pointerEvents="box-none" className="absolute bottom-0 right-0 items-center pt-6" style={[place, { paddingBottom: insets.bottom, ...(layout.landscape ? { paddingTop: 0 } : {}) }]}>
      <View pointerEvents="box-none" className="px-3" onLayout={(event: LayoutChangeEvent) => onHeight?.(event.nativeEvent.layout.height)} style={{ width: layout.panelWidth, gap: layout.gap }}>
        {props.children}
      </View>
    </View>
  );
}

const DISABLED = 0.5;
type ButtonProps = { testID: string; label: string; icon?: ReactNode; /** White: what the person came to do. Glass: going back. */ filled: boolean; busy?: boolean; disabled?: boolean; hidden?: boolean; className?: string; onPress: () => void };

/** The camera's buttons, at least 56 high: white filled or glass (José 17/12: «Listo» must look like a button). */
export function PanelButton(props: ButtonProps) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" disabled={props.busy || props.disabled || props.hidden} onPress={props.onPress} className={`w-full flex-row items-center justify-center gap-2.5 rounded-full px-4 ${props.filled ? 'bg-white' : GLASS} ${props.className ?? ''}`} style={{ minHeight: ROW.button, opacity: props.hidden ? 0 : props.disabled ? DISABLED : 1 }}>
      {props.busy ? <ActivityIndicator color={props.filled ? DARK_TEXT : 'white'} /> : props.icon}
      <Text numberOfLines={1} maxFontSizeMultiplier={FONT_GROWTH} className="shrink text-[17px] font-bold" style={{ color: props.filled ? DARK_TEXT : 'white' }}>{props.label}</Text>
    </Pressable>
  );
}

/** What there is to say, over the controls. */
export function PanelHint({ text }: { text: string | null }) {
  return (
    <View accessibilityLiveRegion="polite" className="items-center justify-center" style={{ height: ROW.hint }}>
      {text ? <View className={`h-full justify-center rounded-full px-4 ${GLASS}`}><Text testID="linea-de-camara" numberOfLines={1} maxFontSizeMultiplier={FONT_GROWTH} className="text-[15px] font-semibold" style={{ color: 'white' }}>{text}</Text></View> : null}
    </View>
  );
}

export const DoneMark = () => <Check size={24} color={DARK_TEXT} />;
