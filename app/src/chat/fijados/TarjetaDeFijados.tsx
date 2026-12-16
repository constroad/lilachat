import { Pressable, Text, View } from 'react-native';
import { Pin } from 'lucide-react-native';
import { formatChatTimestamp } from '@lilachat/shared';
import type { FijadoEnLista } from '../../api/client';
import { CardRows } from '../../ui/CardRows';
import { SectionLabel } from '../../ui/SectionLabel';
import { useColores } from '../../ui/tema';

/** Cuántos se ven en la tarjeta; el resto, en «Ver los N fijados». */
const VISIBLES = 3;

/**
 * «Mensajes fijados · 5» en la info del chat (20/10; diseño
 * `f1-app-info-fijados`): los tres más recientes y el enlace a la lista.
 */
export function TarjetaDeFijados(props: { fijados: FijadoEnLista[]; textoDe: (fijado: FijadoEnLista) => string; nombreDe: (userId: string) => string; onVerTodos: () => void }) {
  const colores = useColores();
  if (props.fijados.length === 0) return null;
  return (
    <View testID="tarjeta-fijados">
      <SectionLabel title="Mensajes fijados" aside={String(props.fijados.length)} />
      <View className="mx-3">
        <CardRows>
          {props.fijados.slice(0, VISIBLES).map((fijado) => (
            <View key={fijado.seq} className="min-h-[54px] flex-row items-center gap-3 px-4 py-2">
              <View className="w-11 items-center">
                <View className="h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                  <Pin size={18} color={colores.primary} />
                </View>
              </View>
              <Text numberOfLines={1} className="min-w-0 flex-1 text-[14px] text-on-surface-variant">
                <Text className="font-bold text-on-surface">{props.nombreDe(fijado.vista.senderId)}: </Text>
                {props.textoDe(fijado)}
              </Text>
              <Text className="text-[12px] text-on-surface-variant">{formatChatTimestamp(fijado.en)}</Text>
            </View>
          ))}
          <Pressable testID="btn-ver-todos-fijados" onPress={props.onVerTodos} android_ripple={{ color: colores.outline }} className="min-h-[50px] items-center justify-center">
            <Text className="text-[15px] font-bold text-primary">{props.fijados.length > VISIBLES ? `Ver los ${props.fijados.length} fijados` : 'Ver fijados'}</Text>
          </Pressable>
        </CardRows>
      </View>
    </View>
  );
}
