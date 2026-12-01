import { isPdfMedia, trueImageMime } from '@lilachat/shared';
import { Types } from 'mongoose';
import { MessageModel, type Message } from '../chatModels.js';
import type { PdfThumbnailMaker } from '../localMediaUploader.js';
import { mediaRoot } from '../mediaDisk.js';
import { pdfThumbnail } from '../pdfThumbnail.js';
import { drawPdfThumbnailOf } from '../pdfThumbnailBackfill.js';

/**
 * The page 1 of a chat PDF as a JPEG, behind its signed address (`botFiles.ts`, José 01/12): Lila attaches it to
 * the expense as the voucher's photo, and Portal only takes `image/*`. The upload already drew it
 * (`media.thumbUrl`); an older PDF without it is drawn here once, on demand, into our own disk, and the message
 * keeps it. Never the PDF bytes: a PDF that does not draw is a 404.
 */
type ThumbnailDeps = { root: () => string | null; make: PdfThumbnailMaker };
type ReadBytes = (url: string) => Promise<Buffer | null>;
const THUMBNAIL_MIME = 'image/jpeg';

let deps: ThumbnailDeps = { root: mediaRoot, make: pdfThumbnail };

/** Tests draw into a temporary folder with a fake maker. */
export function configureMessageThumbnails(next: Partial<ThumbnailDeps>): void {
  deps = { ...deps, ...next };
}

/** Draws the missing page 1 and answers its address, or null without our disk or when the PDF does not draw. */
async function drawnOnDemand(messageId: string, pdfUrl: string, read: ReadBytes): Promise<string | null> {
  const root = deps.root();
  if (!root) return null;
  const outcome = await drawPdfThumbnailOf({ _id: new Types.ObjectId(messageId), media: { url: pdfUrl } }, { root, read, make: deps.make });
  if (outcome !== 'made') {
    console.warn(`[bots] miniatura de PDF no disponible para ${messageId}: ${outcome}`);
    return null;
  }
  const saved = await MessageModel.findById(messageId).select('media.thumbUrl').lean<Pick<Message, 'media'> | null>();
  return saved?.media?.thumbUrl ?? null;
}

/** A not-deleted PDF message's page 1 with an image type, or null. */
export async function readMessageThumbnail(messageId: string, read: ReadBytes): Promise<{ bytes: Buffer; mime: string } | null> {
  const message = await MessageModel.findOne({ _id: messageId, deletedAt: { $exists: false } }).select('media').lean<Pick<Message, 'media'> | null>();
  const media = message?.media;
  if (!media?.url || !isPdfMedia(media)) return null;
  const thumbUrl = media.thumbUrl || (await drawnOnDemand(messageId, media.url, read));
  const bytes = thumbUrl ? await read(thumbUrl) : null;
  if (!bytes) return null;
  const mime = trueImageMime(THUMBNAIL_MIME, bytes);
  return mime.startsWith('image/') ? { bytes, mime } : null;
}
