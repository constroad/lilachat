import { Download, Forward } from 'lucide-react';
import { CAD_CARD_TEXT, cadPdfButtonOf, cadThumbPath, isCadDocument, isOfficeDocument, isPdfMedia, officeExtensionOf, readableFileName, viewerForwardSteps } from '@lilachat/shared';
import { downloadFile } from '../media/downloadFile';
import { CadFileCardWeb, type CadCardAction, type CadCardPdf } from './cad/CadFileCardWeb';
import { useConversacion } from './contextoDeLaConversacion';
import { FileLinkWeb, OfficeFileCardWeb } from './OfficeFileCardWeb';
import { OfficePdfChipWeb, useOfficePdfWeb } from './officePdf/OfficePdfChipWeb';
import { PdfCardWeb } from './PdfCardWeb';
import type { MensajeEnPantalla } from './types';

/**
 * A document in a bubble: a PDF's card with its page, a Word's or Excel's card that opens the viewer and offers
 * «Convertir a PDF» (José 25/12), a DWG's or DXF's card with the plan's picture (José 29/12, `CadFileCardWeb`), or
 * any other file as a download with its own name (José 17/11).
 */
type Media = { url: string; fileName?: string; mime?: string; sizeBytes?: number };

function CadInBubbleWeb({ mensaje, media, onView, onViewPdf }: { mensaje: MensajeEnPantalla; media: Media; onView: () => void; onViewPdf: () => void }) {
  const { chat, jwt, onAccion, yo } = useConversacion();
  const office = useOfficePdfWeb();
  const extension = officeExtensionOf(media) ?? 'dwg';
  const name = readableFileName(media.fileName);
  const pdf: CadCardPdf | null = office ? { ...cadPdfButtonOf(office.viewOnly, office.busy.has(mensaje.seq)), onPress: office.viewOnly ? onViewPdf : () => office.convert(mensaje.seq) } : null;
  const canForward = viewerForwardSteps({ chatId: chat.id, seq: mensaje.seq, secret: Boolean(chat.encrypted), deleted: Boolean(mensaje.deletedAt) });
  const actions: CadCardAction[] = [
    { id: 'descargar', label: CAD_CARD_TEXT.download(extension), icon: <Download size={17} />, onSelect: () => void downloadFile(media.url, name) },
    ...(canForward ? [{ id: 'reenviar', label: CAD_CARD_TEXT.forward, icon: <Forward size={17} />, onSelect: () => onAccion(mensaje, 'reenviar') }] : []),
  ];
  return <CadFileCardWeb testId={mensaje.clientKey} name={name} extension={extension} sizeBytes={media.sizeBytes} thumbPath={cadThumbPath(chat.id, mensaje.seq)} jwt={jwt} pdf={pdf} actions={actions} onView={onView} mine={mensaje.senderId === yo} />;
}

export function DocumentInBubbleWeb({ mensaje, url }: { mensaje: MensajeEnPantalla; url: string }) {
  const { onVerPdf, chat, yo } = useConversacion();
  const media = { ...mensaje.media, url };
  const viewer = onVerPdf && !mensaje.estado ? () => onVerPdf(mensaje) : undefined;
  if (isPdfMedia(media)) return <PdfCardWeb media={media} testId={`pdf-${mensaje.clientKey}`} {...(viewer ? { onOpen: viewer } : {})} />;
  // The plan's PDF shows where nothing may be posted (José 29/12); the card opens the plan viewer.
  const asPdf = onVerPdf && !mensaje.estado ? () => onVerPdf(mensaje, { asPdf: true }) : undefined;
  if (viewer && asPdf && isOfficeDocument(media) && !chat.encrypted) {
    if (isCadDocument(media)) return <CadInBubbleWeb mensaje={mensaje} media={media} onView={viewer} onViewPdf={asPdf} />;
    return <OfficeFileCardWeb media={media} testId={mensaje.clientKey} onOpen={viewer} footer={<OfficePdfChipWeb seq={mensaje.seq} mine={mensaje.senderId === yo} onView={asPdf} />} />;
  }
  return <FileLinkWeb media={media} testId={`archivo-${mensaje.clientKey}`} />;
}
