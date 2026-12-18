import { Pressable, Text, View } from 'react-native';
import { Undo2, X } from 'lucide-react-native';
import { PEN_COLORS, PEN_SIZES } from '@lilachat/shared';
import { useMargenes } from '../../ui/useMargenes';

export type Pen = { color: string; width: number };

/** The width dots grow by this (dp) from the finest. */
const DOT_SMALLEST = 8;
const DOT_STEP = 6;

/** Cancel, the title and «Deshacer», like the crop's bar. */
export function DrawHeader(props: { canUndo: boolean; onCancel: () => void; onUndo: () => void }) {
  const margins = useMargenes();
  return (
    <View className="flex-row items-center px-3 pb-2" style={{ paddingTop: margins.cabecera }}>
      <Pressable testID="btn-cancelar-dibujo" accessibilityLabel="Cancelar el dibujo" onPress={props.onCancel} className="h-11 w-11 items-center justify-center">
        <X size={24} color="white" />
      </Pressable>
      <Text className="flex-1 text-base font-semibold" style={{ color: 'white' }}>Dibujar</Text>
      <Pressable testID="btn-deshacer-trazo" accessibilityLabel="Deshacer" accessibilityState={{ disabled: !props.canUndo }} disabled={!props.canUndo} onPress={props.onUndo} className="h-11 w-11 items-center justify-center" style={{ opacity: props.canUndo ? 1 : 0.4 }}>
        <Undo2 size={22} color="white" />
      </Pressable>
    </View>
  );
}

/** Five colors and three widths, the same as the web's; the dot grows with the line it draws. */
export function PenBar(props: { pen: Pen; onPen: (pen: Pen) => void }) {
  return (
    <View className="flex-row flex-wrap items-center justify-center gap-x-4 gap-y-2 px-3 py-2">
      <View className="flex-row gap-2">
        {PEN_COLORS.map((color, index) => {
          const chosen = props.pen.color === color;
          return (
            <Pressable key={color} testID={`color-trazo-${index}`} accessibilityLabel={`Color ${index + 1}`} accessibilityState={{ selected: chosen }} onPress={() => props.onPen({ ...props.pen, color })} className="h-11 w-11 items-center justify-center rounded-full" style={{ borderWidth: 2, borderColor: chosen ? 'white' : 'transparent' }}>
              <View className="h-8 w-8 rounded-full" style={{ backgroundColor: color, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }} />
            </Pressable>
          );
        })}
      </View>
      <View className="flex-row gap-1">
        {PEN_SIZES.map((size, index) => {
          const chosen = props.pen.width === size.width;
          const dot = DOT_SMALLEST + index * DOT_STEP;
          return (
            <Pressable key={size.key} testID={`grosor-trazo-${size.key}`} accessibilityLabel={`Grosor ${size.label.toLowerCase()}`} accessibilityState={{ selected: chosen }} onPress={() => props.onPen({ ...props.pen, width: size.width })} className="h-11 w-11 items-center justify-center rounded-full" style={{ backgroundColor: chosen ? 'rgba(255,255,255,0.2)' : 'transparent' }}>
              <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: props.pen.color }} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
