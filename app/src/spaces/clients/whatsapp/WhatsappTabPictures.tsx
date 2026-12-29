import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Play } from 'lucide-react-native';
import type { WhatsappTabPicture } from '@lilachat/shared';
import { AlbumGrid } from '../../../chat/AlbumGrid';
import { openFromBubble } from '../../../chat/photoOrigin';
import { photoStyle } from '../../../chat/rowKinds';
import { useVideoFrame } from '../../../chat/useVideoFrame';

/**
 * The photos and videos of a line of the «WhatsApp» tab as the chat draws them (José 29/12: Obrix's lines showed a
 * 110 px thumbnail that did not open): one fills the bubble with its own shape, two or more go as the chat's album.
 * A tap opens the chat's viewer on it, which swipes across every picture of the tab. `seqOf` is the picture's place in
 * that gallery (1, 2…): the viewer grows the photo out of the tapped bubble by it.
 */
type PicturesProps = { pictures: readonly WhatsappTabPicture[]; seqOf: (key: string) => number; onOpen: (seq: number) => void };

const OPEN_LABEL: Record<WhatsappTabPicture['kind'], string> = { image: 'Abrir la foto', video: 'Abrir el video' };

function SinglePicture({ picture, seq, onOpen }: { picture: WhatsappTabPicture; seq: number; onOpen: (seq: number) => void }) {
  const frame = photoStyle(picture);
  // A video on the phone is drawn by one of its frames; a sent one by its thumbnail.
  const still = useVideoFrame(picture.thumbUrl ?? (picture.kind === 'image' ? picture.url : undefined), picture.thumbUrl ? 'image/jpeg' : picture.mime);
  return (
    <Pressable testID={`whatsapp-abrir-${picture.key}`} accessibilityRole="imagebutton" accessibilityLabel={OPEN_LABEL[picture.kind]} onPress={(event) => openFromBubble(event, seq, onOpen)} className="overflow-hidden rounded-[16px]">
      {still ? <Image source={{ uri: still }} recyclingKey={picture.key} contentFit="cover" transition={120} style={frame} /> : <View style={frame} className="bg-black" />}
      {picture.kind === 'video' ? (
        <View className="absolute inset-0 items-center justify-center">
          <View className="h-[54px] w-[54px] items-center justify-center rounded-full bg-black/45">
            <Play size={26} color="white" fill="white" />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

export function WhatsappTabPictures({ pictures, seqOf, onOpen }: PicturesProps) {
  const first = pictures[0];
  if (!first) return null;
  if (pictures.length === 1) return <SinglePicture picture={first} seq={seqOf(first.key)} onOpen={onOpen} />;
  const items = pictures.map((picture) => ({ seq: seqOf(picture.key), clientKey: picture.key, media: { url: picture.url, mime: picture.mime, ...(picture.thumbUrl ? { thumbUrl: picture.thumbUrl } : {}) } }));
  return <AlbumGrid items={items} onOpen={onOpen} testIdPrefix="whatsapp-album" />;
}
