import { Pressable, Text, View } from 'react-native';
import { Eraser, Paintbrush, Sparkles } from 'lucide-react-native';
import { BRUSH_SIZES, type BrushSize, type MaskMode } from '@lilachat/shared';
import { useColores } from '../../ui/tema';

const SIZES = Object.keys(BRUSH_SIZES) as BrushSize[];
/** On-screen dot of each brush size (dp). */
const SIZE_DOT: Record<BrushSize, number> = { S: 6, M: 11, L: 17 };

/**
 * «Recortar» (José, 20/10: «the background was not fully removed and there is
 * no way to erase a part»): erase or restore with the finger, three brush
 * sizes, and the automatic cutout on or off. Like Telegram's sticker editor.
 */
export function CutoutTools(props: {
  mode: MaskMode;
  size: BrushSize;
  automatic: boolean;
  /** No automatic cutout yet (the model was downloading, or there was nobody to cut). */
  automaticAvailable: boolean;
  onMode: (mode: MaskMode) => void;
  onSize: (size: BrushSize) => void;
  onAutomatic: () => void;
}) {
  const colors = useColores();
  const automaticOn = props.automatic && props.automaticAvailable;
  const tool = (mode: MaskMode, label: string, Icon: typeof Eraser) => {
    const active = props.mode === mode;
    return (
      <Pressable testID={`btn-${mode === 'erase' ? 'borrar' : 'restaurar'}-sticker`} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => props.onMode(mode)} className={`h-9 flex-row items-center gap-1.5 rounded-full px-2.5 ${active ? 'bg-primary' : 'bg-white/10'}`}>
        <Icon size={18} color="white" />
        <Text className="text-[12px] font-bold text-white">{label}</Text>
      </Pressable>
    );
  };
  // One UI (José 15/12, prototype `.tools.sub`): pills under the tools: «Fondo automático», «Borrar», «Restaurar».
  return (
    <View testID="herramientas-recorte" className="gap-2 px-3 pb-1 pt-1.5">
      <Text className="px-1 text-center text-[12px] text-white/65">
        {props.mode === 'erase' ? 'Pasa el dedo por lo que quieras quitar.' : 'Pasa el dedo por lo que quieras recuperar de la foto.'}
      </Text>
      <View className="flex-row flex-wrap items-center justify-center gap-1.5">
        <Pressable testID="switch-fondo-automatico" accessibilityRole="switch" accessibilityLabel="Fondo automático" accessibilityState={{ checked: automaticOn }} onPress={props.onAutomatic} className={`h-9 flex-row items-center gap-1.5 rounded-full px-2.5 ${automaticOn ? 'bg-primary' : 'bg-white/10'}`}>
          <Sparkles size={18} color="white" />
          <Text className="text-[12px] font-bold text-white">Fondo automático</Text>
        </Pressable>
        {tool('erase', 'Borrar', Eraser)}
        {tool('restore', 'Restaurar', Paintbrush)}
        <View className="flex-row items-center">
          {SIZES.map((size) => (
            <Pressable key={size} testID={`pincel-${size}`} accessibilityLabel={`Pincel ${size}`} accessibilityState={{ selected: props.size === size }} onPress={() => props.onSize(size)} className="h-9 w-9 items-center justify-center rounded-full" style={{ borderWidth: props.size === size ? 2 : 0, borderColor: colors.primary }}>
              <View className="rounded-full bg-white" style={{ width: SIZE_DOT[size], height: SIZE_DOT[size] }} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
