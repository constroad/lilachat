import type { ReactNode } from 'react';
import { Pressable, StatusBar, Text, View } from 'react-native';
import { Modal } from './Modal';
import { Image } from 'expo-image';
import { ArrowLeft } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { useMargenes } from './useMargenes';
import { useViewerEntrance } from './useViewerEntrance';
import { TOP_SCRIM, VIEWER_BUTTON_CLASS } from './viewerStyle';

export type AccionDelVisor = { testID: string; texto: string; icono: ReactNode; onPress: () => void };

/**
 * Una foto de perfil o de grupo a pantalla completa (José, 18/10: «al tocar
 * la foto de perfil no me deja verla, solo elegir otra»). Como WhatsApp:
 * fondo negro, la foto entera y, si es tuya, las acciones abajo.
 */
export function VisorDeFoto(props: { foto?: string | null; titulo: string; acciones?: AccionDelVisor[]; onCerrar: () => void }) {
  const margenes = useMargenes();
  // One UI (José 15/12, prototype `zin`): grows from 94 % as it fades in, once; still with reduced motion.
  const entrance = useViewerEntrance(Boolean(props.foto));
  return (
    <Modal visible={Boolean(props.foto)} animationType="none" onRequestClose={props.onCerrar} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <Animated.View testID="visor-de-foto" className="flex-1 bg-black" style={entrance}>
        {props.foto ? <Image source={{ uri: props.foto }} style={{ flex: 1 }} contentFit="contain" transition={120} /> : null}
        {/* Prototype `.vtop`: black fading to clear over the photo, a round 40 button, the title in 15 bold. */}
        <View className="absolute inset-x-0 top-0 flex-row items-center gap-1.5 px-2 pb-2.5" style={{ paddingTop: margenes.cabecera + 4, experimental_backgroundImage: TOP_SCRIM }}>
          <Pressable testID="btn-cerrar-visor-de-foto" accessibilityLabel="Cerrar" onPress={props.onCerrar} hitSlop={4} className={VIEWER_BUTTON_CLASS}>
            <ArrowLeft size={22} color="white" />
          </Pressable>
          <Text className="min-w-0 flex-1 text-[15px] font-bold text-white" numberOfLines={1}>
            {props.titulo}
          </Text>
        </View>
        {props.acciones?.length ? (
          <View className="flex-row justify-center gap-10 pt-4" style={{ paddingBottom: margenes.pie + 16 }}>
            {props.acciones.map((accion) => (
              <Pressable key={accion.testID} testID={accion.testID} onPress={accion.onPress} className="min-h-[56px] items-center justify-center gap-1 rounded-2xl px-3 active:scale-95 active:bg-white/10">
                {accion.icono}
                <Text className="text-[13px] font-semibold text-white">{accion.texto}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Animated.View>
    </Modal>
  );
}
