import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Play } from 'lucide-react-native';
import { esMiniaturaCompacta, stickerLinkSourceOf, videoEmbedFor, type VideoEmbed } from '@lilachat/shared';
import { openStickerLink } from './stickers/stickerLinkStore';
import { VideoEmbedPlayer } from './VideoEmbedPlayer';
import { useVistaPrevia } from './useVistaPrevia';

/** The card's picture: the `og:image` shape (1.91:1), with a height cap. */
const IMAGE_ASPECT = 1.91;
/** A fixed width: with a short link the bubble was narrow and the card cramped. */
const CARD_WIDTH = 260;
const IMAGE_MAX_HEIGHT = 160;
const THUMB_SIDE = 72;
/** Pictures that turned out square: next time they are born in their shape, without a jump. */
const squarePictures = new Set<string>();

type LinkPreview = NonNullable<ReturnType<typeof useVistaPrevia>>;
type CardProps = { url: string; jwt: string; mine: boolean; /** The chat a sticker made from the video is sent to (José 06/12). */ chatId?: string };

/**
 * A link card inside the bubble, like WhatsApp (José, 18/10): the image, title,
 * description and site, taken by the server from the page's `og:` tags. While
 * it travels its place is reserved; if the page has none, nothing is drawn and
 * the usual tappable link stays. A video plays over the chat (pending 6).
 */
export function LinkPreviewCard({ url, jwt, mine, chatId }: CardProps) {
  const preview = useVistaPrevia(url, jwt);
  const [square, setSquare] = useState(false);
  // A picture that does not load (a broken `og:image`) leaves no hole: the card goes on without it (20/10).
  const [broken, setBroken] = useState(false);
  const [playing, setPlaying] = useState<VideoEmbed | null>(null);

  // While it travels, its place is reserved: born at 0 dp it pushed the chat when it arrived (20/10).
  if (preview === undefined) return <ReservedCard mine={mine} />;
  if (!preview) return null;
  const picture = broken ? undefined : preview.imagen;
  // A video always goes big with the play over it; a square icon or logo goes small at the side, like WhatsApp.
  const compact = !preview.video && (square || squarePictures.has(picture ?? ''));
  const open = () => {
    const video = videoEmbedFor(preview.url);
    if (video) setPlaying(video);
    else void Linking.openURL(preview.url);
  };
  return (
    <Pressable testID="vista-previa-enlace" onPress={open} className={`m-1 mb-0 overflow-hidden rounded-lg ${mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/[0.06]'}`} style={{ width: CARD_WIDTH }}>
      <View className={compact ? 'flex-row items-center' : ''}>
        {picture ? <CardPicture uri={picture} compact={compact} video={Boolean(preview.video)} onSquare={() => setSquare(true)} onBroken={() => setBroken(true)} /> : null}
        <CardText preview={preview} mine={mine} compact={compact} />
      </View>
      {playing ? <CardVideoPlayer video={playing} link={preview.url} jwt={jwt} chatId={chatId} onClose={() => setPlaying(null)} /> : null}
    </Pressable>
  );
}

/** The `og:image`, with the play over a video's. A square one is remembered so it is born small next time. */
function CardPicture(props: { uri: string; compact: boolean; video: boolean; onSquare: () => void; onBroken: () => void }) {
  const loaded = (event: { source: { width: number; height: number } }) => {
    if (!esMiniaturaCompacta({ ancho: event.source.width, alto: event.source.height, video: props.video })) return;
    squarePictures.add(props.uri);
    props.onSquare();
  };
  return (
    <View>
      <Image
        recyclingKey={props.uri}
        source={{ uri: props.uri }}
        style={props.compact ? { width: THUMB_SIDE, height: THUMB_SIDE } : { width: '100%', aspectRatio: IMAGE_ASPECT, maxHeight: IMAGE_MAX_HEIGHT }}
        contentFit="cover"
        transition={120}
        onLoad={loaded}
        onError={props.onBroken}
      />
      {props.video ? (
        <View testID="play-vista-previa" pointerEvents="none" className="absolute inset-0 items-center justify-center">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-black/55">
            <Play size={22} color="white" fill="white" />
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Title, description and site, in the bubble's own colors. */
function CardText(props: { preview: LinkPreview; mine: boolean; compact: boolean }) {
  const soft = props.mine ? 'text-on-burbuja-propia-suave' : 'text-on-surface-variant';
  return (
    // `flex-1` only beside the thumbnail: in a column, with base 0, the text collapsed to zero height on relayout (20/10).
    <View className={`gap-0.5 px-2.5 py-2 ${props.compact ? 'min-w-0 flex-1' : ''}`}>
      <Text className={`text-[14px] font-semibold ${props.mine ? 'text-on-burbuja-propia' : 'text-on-burbuja-ajena'}`} numberOfLines={2}>
        {props.preview.titulo}
      </Text>
      {props.preview.descripcion ? (
        <Text className={`text-[12px] ${soft}`} numberOfLines={2}>
          {props.preview.descripcion}
        </Text>
      ) : null}
      <Text className={`text-[11px] ${soft}`} numberOfLines={1}>
        {props.preview.sitio}
      </Text>
    </View>
  );
}

/** The video over the chat; «Hacer sticker» (José 06/12) when a chat is open and the server can fetch the link. */
function CardVideoPlayer(props: { video: VideoEmbed; link: string; jwt: string; chatId?: string; onClose: () => void }) {
  const { chatId, jwt, link } = props;
  const makeSticker = chatId && stickerLinkSourceOf(link) ? () => {
    props.onClose();
    void openStickerLink({ jwt, chatId, url: link });
  } : undefined;
  return <VideoEmbedPlayer video={props.video} link={link} onClose={props.onClose} onMakeSticker={makeSticker} />;
}

/** The place of a wide card while its preview travels: same width, image and text height. */
function ReservedCard({ mine }: { mine: boolean }) {
  return (
    <View testID="vista-previa-reservada" className={`m-1 mb-0 overflow-hidden rounded-lg ${mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/[0.06]'}`} style={{ width: CARD_WIDTH }}>
      <View className={mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/10'} style={{ width: '100%', aspectRatio: IMAGE_ASPECT, maxHeight: IMAGE_MAX_HEIGHT }} />
      <View className="gap-1.5 px-2.5 py-2">
        <View className={`h-3.5 w-4/5 rounded ${mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/10'}`} />
        <View className={`h-3 w-3/5 rounded ${mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/10'}`} />
        <View className={`h-2.5 w-1/3 rounded ${mine ? 'bg-on-burbuja-propia/15' : 'bg-primary/10'}`} />
      </View>
    </View>
  );
}
