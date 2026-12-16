import { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Check } from 'lucide-react-native';
import { chatBackgroundSvg, type ChatBackground } from '@lilachat/shared';
import { useTema } from '../../ui/tema';

/**
 * One background of the gallery: a phone-shaped tile with a mini chat (two bubbles) over it, in the theme's mode,
 * its name under it and a check when it is the one in use (One UI rounded, prototype o9 v5).
 */
export const ChatBackgroundTile = memo(function ChatBackgroundTile(props: { background: ChatBackground; width: number; height: number; chosen: boolean; onChoose: (id: string) => void }) {
  const { oscuro, colores } = useTema();
  const { background, chosen } = props;
  const xml = useMemo(() => chatBackgroundSvg(background.id, oscuro ? 'dark' : 'light'), [background.id, oscuro]);
  return (
    <Pressable
      testID={`fondo-${background.id}`}
      accessibilityRole="radio"
      accessibilityLabel={background.name}
      accessibilityState={{ selected: chosen }}
      onPress={() => props.onChoose(background.id)}
      style={{ width: props.width }}
      className="active:opacity-80"
    >
      <View style={{ height: props.height }} className={`overflow-hidden rounded-[20px] border-2 ${chosen ? 'border-primary' : 'border-outline/10'}`}>
        <View pointerEvents="none" className="absolute inset-0">
          {/* The tile's own size: with «100%» the SVG kept the size of its first layout and left a strip (E2E 15/12). */}
          <SvgXml xml={xml} width={props.width} height={props.height} />
        </View>
        <View className="flex-1 justify-end gap-1.5 p-2">
          <View className="max-w-[85%] self-start rounded-xl rounded-bl-sm bg-burbuja-ajena px-2 py-1">
            <Text className="text-[10px] text-on-burbuja-ajena" numberOfLines={1}>¿Ya salió?</Text>
          </View>
          <View className="max-w-[85%] self-end rounded-xl rounded-br-sm bg-burbuja-propia px-2 py-1">
            <Text className="text-[10px] text-on-burbuja-propia" numberOfLines={1}>Va en camino</Text>
          </View>
        </View>
        {chosen ? (
          <View testID={`fondo-elegido-${background.id}`} className="absolute right-2 top-2 h-6 w-6 items-center justify-center rounded-full bg-primary">
            <Check size={15} color={colores['on-primary']} strokeWidth={3} />
          </View>
        ) : null}
      </View>
      <Text className={`mt-1.5 text-center text-[12px] ${chosen ? 'font-semibold text-primary' : 'text-on-surface-variant'}`} numberOfLines={1}>
        {background.name}
      </Text>
    </Pressable>
  );
});
