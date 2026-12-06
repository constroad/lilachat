import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Link2, X } from 'lucide-react-native';
import { primerEnlace, stickerLinkSourceOf } from '@lilachat/shared';
import { openStickerLink } from './stickers/stickerLinkStore';
import { MONO_FONT } from '../ui/monoFont';
import { useVistaPrevia } from './useVistaPrevia';
import { useColores } from '../ui/tema';

/** Asked once typing stops: one page request per letter of the link would be absurd. */
const TYPING_PAUSE_MS = 600;
const THUMB_SIDE = 56;

/**
 * The card of the link being TYPED, over the bar (José, 18/10: it did not
 * show while the address was being typed), like WhatsApp. The X
 * hides it for that link; once sent, the bubble draws its own from the same
 * cache. A video link of the five sites also offers «Hacer sticker» (José
 * 06/12, design sl-02), even before its card arrives.
 */
export function LinkPreviewWhileTyping({ text, jwt, chatId }: { text: string; jwt?: string; chatId?: string }) {
  const colors = useColores();
  const [url, setUrl] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => {
    const pause = setTimeout(() => setUrl(primerEnlace(text)), TYPING_PAUSE_MS);
    return () => clearTimeout(pause);
  }, [text]);
  const shown = url && url !== dismissed ? url : null;
  const preview = useVistaPrevia(shown, jwt);
  const makeSticker = stickerActionOf(shown, jwt, chatId);
  if (!preview && !makeSticker) return null;
  return (
    <View testID="vista-previa-al-escribir" className="flex-row items-center gap-3 border-t border-outline/10 bg-surface px-3 py-2">
      <StripThumb image={preview?.imagen} />
      <StripText preview={preview ?? null} url={shown ?? ''} short={makeSticker !== null} />
      {makeSticker ? <MakeStickerChip onPress={makeSticker} /> : null}
      <Pressable testID="btn-quitar-vista-previa" accessibilityLabel="Quitar la vista previa" onPress={() => setDismissed(url)} className="h-11 w-11 items-center justify-center">
        <X size={18} color={colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

/** «Hacer sticker» for a link the server can fetch, in an open chat; null otherwise. */
function stickerActionOf(url: string | null, jwt: string | undefined, chatId: string | undefined): (() => void) | null {
  if (!url || !jwt || !chatId || !stickerLinkSourceOf(url)) return null;
  return () => void openStickerLink({ jwt, chatId, url });
}

type TypedPreview = NonNullable<ReturnType<typeof useVistaPrevia>>;

function StripThumb(props: { image: string | undefined }) {
  const colors = useColores();
  if (props.image) return <Image recyclingKey={props.image} source={{ uri: props.image }} style={{ width: THUMB_SIDE, height: THUMB_SIDE, borderRadius: 8 }} contentFit="cover" />;
  return (
    <View className="items-center justify-center rounded-lg bg-primary/10" style={{ width: THUMB_SIDE, height: THUMB_SIDE }}>
      <Link2 size={22} color={colors.primary} />
    </View>
  );
}

/** The card's title and description; before the card arrives, the link itself (design sl-02). */
function StripText(props: { preview: TypedPreview | null; url: string; short: boolean }) {
  const { preview } = props;
  return (
    <View className="min-w-0 flex-1">
      {preview ? (
        <Text className="text-[14px] font-semibold text-on-surface" numberOfLines={1}>{preview.titulo}</Text>
      ) : (
        <Text className="text-[14px] text-on-surface-variant" numberOfLines={1} style={{ fontFamily: MONO_FONT }}>{props.url.replace(/^https?:\/\/(www\.)?/, '')}</Text>
      )}
      {preview?.descripcion ? (
        <Text className="text-[12px] text-on-surface-variant" numberOfLines={props.short ? 1 : 2}>
          {preview.descripcion}
        </Text>
      ) : null}
    </View>
  );
}

/** «Hacer sticker» (design sl-02): the filled pill of the link strip. */
function MakeStickerChip(props: { onPress: () => void }) {
  return (
    <Pressable testID="btn-hacer-sticker-enlace" onPress={props.onPress} className="min-h-[44px] items-center justify-center rounded-full bg-primary px-4">
      <Text className="text-[14px] font-bold text-on-primary">Hacer sticker</Text>
    </Pressable>
  );
}
