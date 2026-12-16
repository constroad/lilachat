import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, MessagesSquare } from 'lucide-react-native';
import { textoDelChipDeHilo, type ResumenDeHiloEnCliente } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';
import { AVATAR_DE_AUTOR } from './burbuja';

/** In the Slack format the chip is one compact line, like Slack's: avatars, the count and when the last one came (José 25/10). */
const FLAT_CHIP_AVATAR = 20;
const MONTADO = -8;
/** El `gap-2` entre el avatar del autor y su burbuja (dp): el chip arranca donde la burbuja. */
const SEPARACION_DEL_AVATAR = 8;

/** Where the chip's row sits: under the bubble, in the middle under a notice, or after the avatar in a flat row. */
function chipRowLayout(placement: { mia: boolean; conAvatar: boolean; centered?: boolean; indent?: number }): { className: string; style?: { paddingLeft: number } } {
  const flat = placement.indent !== undefined;
  const justify = placement.centered ? 'justify-center' : placement.mia && !flat ? 'justify-end' : '';
  const className = `${flat ? 'mt-1' : 'mb-1.5 mt-0.5'} flex-row ${justify}`;
  if (flat) return { className, style: { paddingLeft: placement.indent ?? 0 } };
  return { className, style: placement.conAvatar && !placement.centered ? { paddingLeft: AVATAR_DE_AUTOR + SEPARACION_DEL_AVATAR } : undefined };
}

/**
 * Under a thread's root (E3, 20/10). Under a bubble it is the One UI link
 * (José 15/12, prototype `.thr`): the thread icon, the reply count and the
 * time of the last one in the accent, 13 bold, with a «Nuevo» pill when there are unread
 * replies (José 16/11). In a flat row (Slack format), who answered last, the
 * count and the arrow in a box. Tapping it opens the thread.
 */
export const ChipDeHilo = memo(function ChipDeHilo(props: {
  seq: number;
  hilo: ResumenDeHiloEnCliente;
  mia: boolean;
  /** En un grupo, lo ajeno lleva el avatar del autor: el chip se alinea con la burbuja. */
  conAvatar: boolean;
  nombres: ReadonlyMap<string, string>;
  fotos: ReadonlyMap<string, string>;
  nuevas: boolean;
  onAbrir: (seq: number) => void;
  /** Under a highlighted notice, in the middle (21/10). */
  centered?: boolean;
  /** Under a flat row (Slack format): on the left, after the avatar. */
  indent?: number;
}) {
  const colores = useColores();
  const texto = textoDelChipDeHilo(props.hilo);
  if (!texto) return null;
  const [cantidad, ...resto] = texto.split(' · ');
  const flat = props.indent !== undefined;
  if (!flat) {
    return (
      <View {...chipRowLayout(props)}>
        <Pressable
          testID={`chip-hilo-${props.seq}`}
          accessibilityRole="button"
          accessibilityLabel={`${texto}${props.nuevas ? '. Hay respuestas sin leer' : ''}. Abrir el hilo`}
          onPress={() => props.onAbrir(props.seq)}
          hitSlop={8}
          className="min-h-[32px] max-w-[80%] flex-row items-center gap-1.5 px-1"
        >
          <MessagesSquare size={16} color={colores.primary} />
          <Text className="flex-shrink text-[13px] font-bold text-primary" numberOfLines={1}>{texto}</Text>
          {props.nuevas ? (
            <View testID={`hilo-nuevas-${props.seq}`} className="rounded-full bg-primary px-2 py-0.5">
              <Text className="text-[11px] font-bold text-on-primary">Nuevo</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
    );
  }
  return (
    <View {...chipRowLayout(props)}>
      <Pressable
        testID={`chip-hilo-${props.seq}`}
        accessibilityRole="button"
        accessibilityLabel={`${texto}${props.nuevas ? '. Hay respuestas sin leer' : ''}. Abrir el hilo`}
        onPress={() => props.onAbrir(props.seq)}
        className={`min-h-[36px] max-w-full flex-shrink flex-row items-center gap-2 rounded-lg border px-2 ${props.nuevas ? 'border-primary/50 bg-primary/[0.08]' : 'border-outline/15 bg-surface'}`}
      >
        <View className="flex-row">
          {(props.hilo.autores ?? []).map((autor, indice) => (
            <View key={autor} style={indice > 0 ? { marginLeft: MONTADO } : undefined}>
              <Avatar nombre={props.nombres.get(autor) ?? '?'} foto={props.fotos.get(autor)} tamano={FLAT_CHIP_AVATAR} />
            </View>
          ))}
        </View>
        <Text className={`text-[14px] font-bold ${props.nuevas ? 'text-primary' : 'text-on-surface-variant'}`} numberOfLines={1}>{cantidad}</Text>
        {resto.length > 0 ? <Text className="flex-shrink text-[12px] text-on-surface-variant" numberOfLines={1}>· {resto.join(' · ')}</Text> : null}
        {props.nuevas ? (
          <View testID={`hilo-nuevas-${props.seq}`} className="rounded-full bg-primary px-2 py-0.5">
            <Text className="text-[11px] font-bold text-on-primary">Nuevo</Text>
          </View>
        ) : null}
        <ChevronRight size={16} color={colores['on-surface-variant']} />
      </Pressable>
    </View>
  );
});
