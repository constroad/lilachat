import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MessageCircle, MessagesSquare, Pencil, Plus, Sticker, Trash2 } from 'lucide-react-native';
import { EMOJIS_RAPIDOS } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { AVATAR_DE_AUTOR } from '../burbuja';

/** El `gap-2` entre el avatar del autor y su burbuja (dp). */
const SEPARACION_DEL_AVATAR = 8;

/**
 * La barra de reacciones sobre el mensaje elegido (20/10; diseño
 * `f1-app-reacciones`): los seis rápidos y «+» para el resto. El emoji que ya
 * puse lleva un círculo tintado; tocarlo de nuevo lo quita. Botones de 40 de
 * ancho (44 de alto) y sin la sangría del avatar: así entra en 360 dp.
 *
 * Debajo, «Responder en hilo» cuando se puede (José, 20/10: «al tocar un
 * mensaje aparecen solo emojis; ahí también la manera de crear hilos»). En la
 * barra de arriba era un ícono sin nombre y no se encontraba.
 */
export function BarraDeReacciones(props: { seq: number; mia: boolean; conAvatar: boolean; miEmoji: string | null; onElegir: (seq: number, emoji: string | null) => void; onMas: (seq: number) => void; onHilo?: (seq: number) => void; onEditar?: (seq: number) => void; /** My own reply in a thread (28/10): there was no other way to delete it on the phone. */ onDelete?: (seq: number) => void; /** A GIF (pending 37, José 22/10): «Convertir en sticker animado». */ onGifSticker?: (seq: number) => void; /** «Enviar al grupo de WhatsApp» on a thread's photo or document of a client's channel (José 25/12). */ onWhatsapp?: (seq: number) => void; /** Over a highlighted notice, in the middle (21/10). */ centered?: boolean; /** Over a flat row (Slack format): on the left, after the avatar. */ indent?: number }) {
  const colores = useColores();
  return (
    <View className={`mb-1 mt-1 flex-row ${props.centered ? 'justify-center' : props.mia && props.indent === undefined ? 'justify-end' : ''}`} style={props.indent !== undefined ? { paddingLeft: props.indent } : props.conAvatar && !props.centered ? { paddingLeft: AVATAR_DE_AUTOR + SEPARACION_DEL_AVATAR } : undefined}>
      <View testID={`barra-reacciones-${props.seq}`} className={`overflow-hidden border border-outline/10 bg-surface shadow-sm ${hasActionRows(props) ? 'rounded-3xl' : 'rounded-full'}`} style={{ elevation: 4 }}>
      <View className="flex-row items-center gap-0.5 px-1.5 py-1">
        {EMOJIS_RAPIDOS.map((emoji) => {
          const elegido = props.miEmoji === emoji;
          return (
            <Pressable
              key={emoji}
              testID={`reaccion-rapida-${emoji}`}
              accessibilityRole="button"
              accessibilityLabel={elegido ? `Quitar ${emoji}` : `Reaccionar con ${emoji}`}
              onPress={() => props.onElegir(props.seq, elegido ? null : emoji)}
              className={`h-11 w-10 items-center justify-center rounded-full ${elegido ? 'bg-primary/15' : ''}`}
            >
              <Text className="text-[26px]">{emoji}</Text>
            </Pressable>
          );
        })}
        <View className="mx-0.5 h-6 w-px bg-outline/20" />
        <Pressable testID="reaccion-mas" accessibilityRole="button" accessibilityLabel="Más emojis" onPress={() => props.onMas(props.seq)} className="h-11 w-10 items-center justify-center rounded-full bg-background">
          <Plus size={20} color={colores['on-surface-variant']} />
        </Pressable>
      </View>
      <BarAction testID="reaccion-hilo" seq={props.seq} onPress={props.onHilo} icon={<MessagesSquare size={18} color={colores.primary} />} label="Responder en hilo" />
      <BarAction testID="reaccion-enviar-al-grupo" seq={props.seq} onPress={props.onWhatsapp} icon={<MessageCircle size={18} color={colores['en-linea']} />} label="Enviar al grupo de WhatsApp" />
      <BarAction testID="reaccion-gif-a-sticker" seq={props.seq} onPress={props.onGifSticker} icon={<Sticker size={18} color={colores.primary} />} label="Convertir en sticker animado" />
      {/* Editing inside a thread (José, 20/10: «I can't edit my message in a thread»). */}
      <BarAction testID="reaccion-editar" seq={props.seq} onPress={props.onEditar} icon={<Pencil size={18} color={colores.primary} />} label="Editar" />
      <BarAction testID="reaccion-eliminar" seq={props.seq} onPress={props.onDelete} icon={<Trash2 size={18} color={colores.error} />} label="Eliminar" danger />
      </View>
    </View>
  );
}

type ActionHandlers = Partial<Record<'onHilo' | 'onWhatsapp' | 'onGifSticker' | 'onEditar' | 'onDelete', (seq: number) => void>>;

/** With a row under the emojis the bar is a card, not a pill. */
const hasActionRows = (handlers: ActionHandlers): boolean => Boolean(handlers.onHilo || handlers.onWhatsapp || handlers.onGifSticker || handlers.onEditar || handlers.onDelete);

/** One row under the emojis (thread, WhatsApp, sticker, edit, delete); nothing without its handler. */
function BarAction(props: { testID: string; seq: number; onPress?: (seq: number) => void; icon: ReactNode; label: string; danger?: boolean }) {
  const { onPress, seq } = props;
  if (!onPress) return null;
  return (
    <Pressable testID={props.testID} accessibilityRole="button" onPress={() => onPress(seq)} className="min-h-[44px] flex-row items-center gap-2.5 border-t border-outline/10 px-4">
      {props.icon}
      <Text className={`text-[14px] font-medium ${props.danger ? 'text-error' : 'text-on-surface'}`}>{props.label}</Text>
    </Pressable>
  );
}

