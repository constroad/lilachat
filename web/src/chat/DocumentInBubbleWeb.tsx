import { isOfficeDocument, isPdfMedia } from '@lilachat/shared';
import { useConversacion } from './contextoDeLaConversacion';
import { FileLinkWeb, OfficeFileCardWeb } from './OfficeFileCardWeb';
import { OfficePdfChipWeb } from './officePdf/OfficePdfChipWeb';
import { PdfCardWeb } from './PdfCardWeb';
import type { MensajeEnPantalla } from './types';

/**
 * A document in a bubble: a PDF's card with its page, a Word's or Excel's card that opens the viewer and offers
 * «Convertir a PDF» (José 25/12), or any other file as a download with its own name (José 17/11).
 */
export function DocumentInBubbleWeb({ mensaje, url }: { mensaje: MensajeEnPantalla; url: string }) {
  const { onVerPdf, chat, yo } = useConversacion();
  const media = { ...mensaje.media, url };
  const viewer = onVerPdf && !mensaje.estado ? () => onVerPdf(mensaje) : undefined;
  if (isPdfMedia(media)) return <PdfCardWeb media={media} testId={`pdf-${mensaje.clientKey}`} {...(viewer ? { onOpen: viewer } : {})} />;
  if (viewer && isOfficeDocument(media) && !chat.encrypted) return <OfficeFileCardWeb media={media} testId={mensaje.clientKey} onOpen={viewer} footer={<OfficePdfChipWeb seq={mensaje.seq} mine={mensaje.senderId === yo} onView={viewer} />} />;
  return <FileLinkWeb media={media} testId={`archivo-${mensaje.clientKey}`} />;
}
