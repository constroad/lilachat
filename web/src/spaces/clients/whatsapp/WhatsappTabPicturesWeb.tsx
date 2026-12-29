import type { WhatsappTabPicture } from '@lilachat/shared';
import { AlbumGridWeb } from '../../../chat/AlbumGridWeb';
import { PictureInBubble } from '../../../chat/PictureInBubble';

/**
 * The photos and videos of a line of the «WhatsApp» tab as the chat draws them (José 29/12: Obrix's lines showed a
 * 110 px thumbnail that did not open): one fills the bubble with its own shape (`PictureInBubble`), two or more go as
 * the chat's album. A click opens the chat's viewer on it, which swipes across every picture of the tab; `seqOf` is
 * the picture's place in that gallery (1, 2…).
 */
type PicturesProps = { pictures: readonly WhatsappTabPicture[]; seqOf: (key: string) => number; onOpen: (seq: number) => void };

const ALT: Record<WhatsappTabPicture['kind'], string> = { image: 'Foto', video: 'Video' };

const mediaOf = (picture: WhatsappTabPicture) => ({ url: picture.url, mime: picture.mime, ...(picture.thumbUrl ? { thumbUrl: picture.thumbUrl } : {}), ...(picture.width && picture.height ? { width: picture.width, height: picture.height } : {}), ...(picture.durationMs ? { durationMs: picture.durationMs } : {}) });

export function WhatsappTabPicturesWeb({ pictures, seqOf, onOpen }: PicturesProps) {
  const first = pictures[0];
  if (!first) return null;
  if (pictures.length === 1) return <PictureInBubble testId={`whatsapp-abrir-${first.key}`} media={mediaOf(first)} alt={ALT[first.kind]} uploading={false} onOpen={() => onOpen(seqOf(first.key))} />;
  const items = pictures.map((picture) => ({ seq: seqOf(picture.key), body: ALT[picture.kind], media: mediaOf(picture) }));
  return <AlbumGridWeb items={items} onOpen={(item) => onOpen(item.seq)} testIdPrefix="whatsapp-album" />;
}
