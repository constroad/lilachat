import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { CircleAlert, Play, X } from 'lucide-react-native';
import { bubbleCropAnchor, canCallOff, isAnimatedImage } from '@lilachat/shared';
import { useAnimatedStop } from './stickers/StickerMessage';
import { FileCard } from './TarjetaDeArchivo';
import { NotaDeVoz } from './NotaDeVoz';
import { etiquetaDeSubida } from './progresoDeSubida';
import { AnilloDeSubida } from './AnilloDeSubida';
import { copiaLocalDe, reintentarArchivo } from './colaDeArchivos';
import { cancelFile } from './colaDeArchivos';
import { UploadedPicture, useSteadyUri } from './UploadedPicture';
import { isThumblessVideo, miniaturaDe } from './filasDelChat';
import { isFileMime, isPending, isVoiceMime, photoStyle, type Row } from './rowKinds';
import { useColores } from '../ui/tema';
import { openFromBubble } from './photoOrigin';
import { useVideoFrame } from './useVideoFrame';

/** Full photos already asked for on a touch: a scroll over the same photo does not ask again. */
const prefetched = new Set<string>();

/**
 * Plan 1, F2: the full photo starts downloading when the finger lands, not when
 * the viewer asks for it. To disk only: holding decoded photos in memory for
 * every touch would cost a low-end phone what the viewer needs.
 */
function prefetchFullPhoto(media: { url?: string; mime?: string } | undefined): void {
  const url = media?.url;
  if (!url || !(media.mime ?? '').startsWith('image/') || isAnimatedImage(media.mime) || prefetched.has(url)) return;
  prefetched.add(url);
  void Image.prefetch(url, 'disk');
}

type Picture = { uri?: string; width?: number; height?: number; stamped?: boolean };

const idOf = (item: Row): string => (isPending(item) ? item.clientKey : String(item.seq));

/** The photo or video a row draws, on its way or sent; `null` when it is something else. */
function pictureOf(item: Row): Picture | null {
  if (isPending(item)) return item.mediaUri && !isFileMime(item.mediaMime) ? { uri: item.mediaUri, width: item.mediaAncho, height: item.mediaAlto } : null;
  const { media } = item;
  if (!media || isFileMime(media.mime) || !(miniaturaDe(media) || isThumblessVideo(media))) return null;
  // What I just sent keeps its local copy: the same file it was drawn with while it went up.
  return { ...media, uri: miniaturaDe(media) ? (copiaLocalDe(item.clientKey) ?? miniaturaDe(media)) : undefined };
}

/**
 * What a message carries besides its text: a voice note, a file card, a photo
 * or video (with its play button), or what is still uploading. Out of
 * `MessageRow` so the bubble and the flat row (Slack format, design `s-01`)
 * draw the same thing.
 */
export function MessageMedia({ item, mine, selecting, onSelect, onOpen, onGifTap, flat = false, author }: { item: Row; mine: boolean; selecting?: boolean; onSelect?: (seq: number) => void; onOpen?: (seq: number) => void; /** A tap on a GIF: its floating options (pending 37, José 22/10). */ onGifTap?: (seq: number) => void; /** No bubble behind it (Slack format): an upload in flight is drawn on the screen's colors. */ flat?: boolean; /** Who sent it: a voice note shows their photo, like WhatsApp. */ author?: { name: string; photo?: string } }) {
  const colores = useColores();
  const fallo = isPending(item) ? item.fallo : undefined;
  const subida = etiquetaDeSubida({ razon: isPending(item) ? (item.progreso ?? 0) : 0, fallido: Boolean(fallo) });
  // A GIF moves in the bubble and stops after a while, like the stickers; a tap on a stopped one plays it again (backlog 37).
  const gif = !isPending(item) && isAnimatedImage(item.media?.mime);
  const gifStop = useAnimatedStop(gif && !isPending(item) ? item.media?.url : undefined, gif);
  const ink = flat ? { box: 'bg-primary/10', title: 'text-on-surface', hint: 'text-on-surface-variant', spinner: colores.primary } : { box: 'bg-on-burbuja-propia/20', title: 'text-on-burbuja-propia', hint: 'text-on-burbuja-propia-suave', spinner: colores['on-burbuja-propia'] };
  const picture = pictureOf(item);
  // A video on the phone is drawn by one of its frames, never given to the image whole (E2E 17/12).
  const frame = useVideoFrame(picture?.uri, isPending(item) ? item.mediaMime : item.media?.mime);
  const steady = useSteadyUri(item.clientKey, frame ?? undefined, isPending(item));
  return (
    <>
      {!isPending(item) && item.media && isVoiceMime(item.media.mime) ? (
        <NotaDeVoz
          id={`${item.chatId}:${item.seq}`}
          url={item.media.url ?? ''}
          durationMs={item.media.durationMs}
          onda={item.media.onda}
          mia={mine}
          author={author}
        />
      ) : null}

      {/* Un ARCHIVO no es una foto: es una tarjeta con su nombre. */}
      {!isPending(item) && item.media && isFileMime(item.media.mime) && !isVoiceMime(item.media.mime) ? (
        <FileCard
          seq={item.seq}
          at={item.at}
          media={item.media}
          mia={mine}
          onPress={() => !isPending(item) && (selecting ? onSelect?.(item.seq) : onOpen?.(item.seq))}
          // Like a photo: the card took the touch and a long press opened the file instead of selecting it (28/10).
          onLongPress={() => {
            if (isPending(item)) return;
            void Haptics.selectionAsync();
            onSelect?.(item.seq);
          }}
        />
      ) : null}

      {/* A secret chat's photo or video while the phone decrypts it (pending 67): its shape, and why it is not there yet. */}
      {!isPending(item) && item.media?.sealed ? (
        <View testID={`media-sellado-${item.seq}`} style={photoStyle(item.media)} className="items-center justify-center gap-2 bg-black/40">
          {item.media.sealed === 'opening' ? <ActivityIndicator color="#ffffff" /> : <CircleAlert size={22} color="#ffffff" />}
          <Text className="text-[12px] font-semibold text-white">{item.media.sealed === 'opening' ? 'Descifrando…' : 'No se pudo abrir'}</Text>
        </View>
      ) : null}

      {/* One slot for a photo or video on its way and once sent (CHAT-MOTION d): with two, the picture
          went blank and loaded again the moment the server confirmed it. */}
      {picture ? (
        <Pressable
          testID={isPending(item) ? `media-pendiente-${item.clientKey}` : `media-${item.seq}`}
          // On its way, a touch is the row's: a failed one asks what to do with it.
          disabled={isPending(item)}
          // The photo took the touch and the row's long press never arrived: a photo or a GIF could not be selected.
          onLongPress={() => {
            if (isPending(item)) return;
            void Haptics.selectionAsync();
            onSelect?.(item.seq);
          }}
          delayLongPress={350}
          onPressIn={() => !isPending(item) && !selecting && !item.media?.sealed && prefetchFullPhoto(item.media)}
          onPress={(event) => {
            if (isPending(item)) return;
            // A GIF plays again and offers to become my sticker (José, 22/10), on the same tap.
            if (gif && !selecting && onGifTap) {
              if (gifStop.stopped) gifStop.replay();
              return onGifTap(item.seq);
            }
            if (gifStop.stopped && !selecting) return gifStop.replay();
            if (selecting) onSelect?.(item.seq);
            else openFromBubble(event, item.seq, onOpen);
          }}
        >
          {steady.uri ? (
            <UploadedPicture key={item.clientKey} clientKey={item.clientKey} state={isPending(item) ? (subida.girando ? 'sending' : 'failed') : 'sent'} ratio={isPending(item) ? item.progreso : 1}>
              <Image
                ref={gif ? gifStop.ref : undefined}
                recyclingKey={item.clientKey}
                source={{ uri: steady.uri }}
                onError={steady.drop}
                style={photoStyle(picture)}
                contentFit="cover"
                contentPosition={bubbleCropAnchor(picture)}
                transition={120}
              />
            </UploadedPicture>
          ) : (
            // A video whose thumbnail could not be made (QA 22/10: the bubble shrank to its time): a dark frame under the play.
            <View testID={`video-sin-miniatura-${idOf(item)}`} style={photoStyle(picture)} className="bg-black" />
          )}
          {/* El PLAY sobre la miniatura. Un video y una foto se veían
              exactamente igual —la miniatura es un cuadro del video— así
              que no había forma de saber que eso se podía reproducir. */}
          {gif ? (
            <View testID={`gif-${idOf(item)}`} className="absolute bottom-2 left-2 flex-row items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5">
              {gifStop.stopped ? <Play size={12} color="#ffffff" fill="#ffffff" /> : null}
              <Text className="text-[11px] font-bold text-white">GIF</Text>
            </View>
          ) : null}
          {!isPending(item) && (item.media?.mime ?? '').startsWith('video/') ? (
            <View
              testID={`play-${item.seq}`}
              className="absolute inset-0 items-center justify-center"
            >
              <View className="h-[54px] w-[54px] items-center justify-center rounded-full bg-black/45">
                <Play size={26} color="#ffffff" fill="#ffffff" />
              </View>
            </View>
          ) : null}
          {isPending(item) ? <AnilloDeSubida razon={item.progreso ?? 0} fallido={!subida.girando} textoDelFallo={subida.texto} onRetry={() => void reintentarArchivo(item.clientKey)} onCancel={() => void cancelFile(item.clientKey)} /> : null}
        </Pressable>
      ) : null}

      {isPending(item) && item.mediaUri && isFileMime(item.mediaMime) ? (
        // A file in flight is not previewed either: it showed an empty square
        // in the bubble's color with a percentage on top.
        <View
          testID={`archivo-pendiente-${item.clientKey}`}
          className="min-w-[200px] flex-row items-center gap-3 px-3 py-2.5"
        >
          <View className={`h-10 w-10 items-center justify-center rounded-lg ${ink.box}`}>
            {subida.girando ? <ActivityIndicator color={ink.spinner} /> : <CircleAlert size={20} color={colores.error} />}
          </View>
          <View className="min-w-0 flex-1">
            <Text className={`text-[14px] font-semibold ${ink.title}`} numberOfLines={2}>
              {item.mediaNombre ?? 'Archivo'}
            </Text>
            <Text className={`text-[11px] ${subida.girando ? ink.hint : 'text-error'}`}>
              {subida.texto}
            </Text>
          </View>
          {subida.girando && canCallOff(item.progreso) ? (
            <Pressable testID="cancelar-subida" accessibilityRole="button" accessibilityLabel="Cancelar el envío" onPress={() => void cancelFile(item.clientKey)} hitSlop={8} className="h-9 w-9 items-center justify-center">
              <X size={18} color={ink.spinner} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </>
  );
}
