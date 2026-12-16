import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { ImagePlus, X } from 'lucide-react-native';
import { elegirFotoRedonda, type FotoElegida } from '../chat/fotoDeGrupo';
import { FormRow } from '../ui/form/FormCard';

/** The picture of a reminder of the group (19/10): 16:9, as a cover. */
const ASPECT = 16 / 9;
const PICKER = { titulo: 'Imagen del recordatorio', mensaje: 'Una foto que acompañe el aviso.', nombrePorDefecto: 'recordatorio.jpg', aspecto: [16, 9] as [number, number] };

/**
 * Picking (or taking off) the picture of a group's reminder, a row of its card; it goes up on saving.
 * When editing, `actual` is the one it has: it shows, and the X takes it off.
 */
export function ImagenDeRecordatorio(props: { foto: FotoElegida | null; onCambiar: (foto: FotoElegida | null) => void; actual?: string; onQuitarActual?: () => void }) {
  const pick = async () => {
    const result = await elegirFotoRedonda(PICKER);
    if (result.tipo === 'foto') props.onCambiar(result.foto);
  };
  const uri = props.foto?.uri ?? props.actual;
  if (!uri) return <FormRow testID="btn-imagen-recordatorio" Icon={ImagePlus} title="Agregar foto" onPress={() => void pick()} />;
  return (
    <View testID="imagen-recordatorio" className="m-3 overflow-hidden rounded-[18px]">
      <Pressable onPress={() => void pick()} accessibilityRole="button" accessibilityLabel="Cambiar la imagen">
        <Image source={{ uri }} style={{ width: '100%', aspectRatio: ASPECT }} contentFit="cover" />
      </Pressable>
      <Pressable
        testID="btn-quitar-imagen-recordatorio"
        accessibilityRole="button"
        accessibilityLabel="Quitar la imagen"
        onPress={() => (props.foto ? props.onCambiar(null) : props.onQuitarActual?.())}
        className="absolute right-2 top-2 h-11 w-11 items-center justify-center rounded-full bg-black/50"
      >
        <X size={18} color="white" />
      </Pressable>
    </View>
  );
}
