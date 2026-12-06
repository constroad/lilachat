import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Link2, X } from 'lucide-react-native';
import { primerEnlace, stickerLinkSourceOf } from '@lilachat/shared';
import { openStickerLink } from './stickers/stickerLinkStore';
import { MONO_FONT } from '../ui/monoFont';
import { useVistaPrevia } from './useVistaPrevia';
import { useColores } from '../ui/tema';

/** Se espera a que se deje de tipear: pedir la página por cada letra del link sería absurdo. */
const ESPERA_AL_TIPEAR_MS = 600;
const LADO_DE_LA_MINIATURA = 56;

/**
 * La tarjeta del link que se está ESCRIBIENDO, arriba de la barra (José,
 * 18/10: «cuando estamos escribiendo la url en el input no se muestra»), como
 * WhatsApp. La X la esconde para ese link; al enviarlo, la burbuja dibuja la
 * suya desde la misma caché.
 */
export function VistaPreviaAlEscribir({ texto, jwt, chatId }: { texto: string; jwt?: string; chatId?: string }) {
  const colores = useColores();
  const [url, setUrl] = useState<string | null>(null);
  const [descartada, setDescartada] = useState<string | null>(null);
  useEffect(() => {
    const espera = setTimeout(() => setUrl(primerEnlace(texto)), ESPERA_AL_TIPEAR_MS);
    return () => clearTimeout(espera);
  }, [texto]);
  const vigente = url && url !== descartada ? url : null;
  const vista = useVistaPrevia(vigente, jwt);
  // José 06/12 (design sl-02): a video link of the five sites offers «Hacer sticker», even before its card arrives.
  const sticker = vigente && jwt && chatId && stickerLinkSourceOf(vigente) ? () => void openStickerLink({ jwt, chatId, url: vigente }) : null;
  if (!vista && !sticker) return null;
  return (
    <View testID="vista-previa-al-escribir" className="flex-row items-center gap-3 border-t border-outline/10 bg-surface px-3 py-2">
      {vista?.imagen ? (
        <Image recyclingKey={vista.imagen} source={{ uri: vista.imagen }} style={{ width: LADO_DE_LA_MINIATURA, height: LADO_DE_LA_MINIATURA, borderRadius: 8 }} contentFit="cover" />
      ) : (
        <View className="items-center justify-center rounded-lg bg-primary/10" style={{ width: LADO_DE_LA_MINIATURA, height: LADO_DE_LA_MINIATURA }}>
          <Link2 size={22} color={colores.primary} />
        </View>
      )}
      <View className="min-w-0 flex-1">
        {vista ? (
          <Text className="text-[14px] font-semibold text-on-surface" numberOfLines={1}>
            {vista.titulo}
          </Text>
        ) : (
          <Text className="text-[14px] text-on-surface-variant" numberOfLines={1} style={{ fontFamily: MONO_FONT }}>
            {vigente?.replace(/^https?:\/\/(www\.)?/, '')}
          </Text>
        )}
        {vista?.descripcion ? (
          <Text className="text-[12px] text-on-surface-variant" numberOfLines={sticker ? 1 : 2}>
            {vista.descripcion}
          </Text>
        ) : null}
      </View>
      {sticker ? (
        <Pressable testID="btn-hacer-sticker-enlace" onPress={sticker} className="min-h-[44px] items-center justify-center rounded-full bg-primary px-4">
          <Text className="text-[14px] font-bold text-on-primary">Hacer sticker</Text>
        </Pressable>
      ) : null}
      <Pressable testID="btn-quitar-vista-previa" accessibilityLabel="Quitar la vista previa" onPress={() => setDescartada(url)} className="h-11 w-11 items-center justify-center">
        <X size={18} color={colores['on-surface-variant']} />
      </Pressable>
    </View>
  );
}
