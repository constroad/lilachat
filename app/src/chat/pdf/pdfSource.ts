import { convertedPdfFilesOf, isCadDocument, isOfficeDocument, isWhatsappConvertible, officePdfPath, OFFICE_PDF_TEXT, PDF_READINESS_TEXT, readableFileName, whatsappFilePdfPath, type PdfReadiness, type ViewerFile, type WhatsappGroupMessage } from '@lilachat/shared';

/**
 * Which messages open in the PDF viewer and how its failures read (pending 7).
 * PURE.
 */
export type ChatPdf = {
  seq: number;
  url: string;
  name: string;
  at: string;
  mime: string;
  /** Its address is still being asked (a card's «Ver PDF», José 16/12): the viewer is open and waits. */
  awaited?: true;
  /** A Word or Excel shown as the server's PDF (José 25/12): its own texts, and the session to ask for it. */
  kind?: 'office';
  /** A CAD plan (DWG, DXF) drawn as a PDF (José 29/12): its failure says to download it. */
  plan?: true;
  headers?: Record<string, string>;
  /** The document itself: «Abrir con otra app» and «Compartir» hand this one, not the PDF. */
  original?: { url: string; mime?: string; name: string };
};

type MediaLike = { url?: string; mime?: string; fileName?: string };
type MessageLike = { seq: number; at: string; deletedAt?: string | null; media?: MediaLike | null };

/** The viewer's entry for a document the server shows as a PDF at `url`, with the session; the original stays the way out. */
function serverPdfOf(params: { seq: number; at: string; url: string; jwt: string; media: MediaLike & { url: string } }): ChatPdf {
  const name = readableFileName(params.media.fileName);
  return {
    seq: params.seq,
    at: params.at,
    mime: 'application/pdf',
    kind: 'office',
    ...(isCadDocument(params.media) ? { plan: true as const } : {}),
    name,
    url: params.url,
    headers: { Authorization: `Bearer ${params.jwt}` },
    original: { url: params.media.url, mime: params.media.mime, name },
  };
}

export const isPdf = (mime: string | undefined): boolean => mime === 'application/pdf';

/** The chat's PDFs, newest first, for the viewer and its «Compartido en el chat» strip. */
export function chatPdfs(messages: readonly MessageLike[]): ChatPdf[] {
  const pdfs: ChatPdf[] = [];
  for (const message of messages) {
    const media = message.media;
    if (message.deletedAt || !media?.url || !isPdf(media.mime) || message.seq <= 0) continue;
    pdfs.push({ seq: message.seq, url: media.url, name: media.fileName?.trim() || 'Documento PDF', at: message.at, mime: 'application/pdf' });
  }
  return pdfs.sort((a, b) => b.seq - a.seq);
}

/**
 * The chat's Word, Excel and other office documents (José 25/12: «no puedo abrirlo»), shown in the same viewer
 * as the PDF the server makes of them. A secret chat's file (`file:`) never goes to the server.
 */
export function chatOfficeDocs(messages: readonly MessageLike[], chat: { chatId: string; jwt: string; baseUrl: string }): ChatPdf[] {
  const docs: ChatPdf[] = [];
  for (const message of messages) {
    const media = message.media;
    if (message.deletedAt || !media?.url || media.url.startsWith('file:') || message.seq <= 0 || !isOfficeDocument(media)) continue;
    docs.push(serverPdfOf({ seq: message.seq, at: message.at, url: `${chat.baseUrl}${officePdfPath(chat.chatId, message.seq)}`, jwt: chat.jwt, media: { ...media, url: media.url } }));
  }
  return docs.sort((a, b) => b.seq - a.seq);
}

type GroupMessageLike = Pick<WhatsappGroupMessage, 'id' | 'at' | 'kind' | 'media'>;
const GROUP_PDF_SEQ = 1;

/**
 * A Word, Excel or plan the client's WhatsApp group sent, as the tab's viewer shows it (José 29/12): the server's PDF
 * of that mirror message, only for the tab's readers. null for a photo, a PDF or anything else.
 */
export function whatsappGroupPdf(message: GroupMessageLike, target: { jwt: string; spaceId: string; clientId: string }, baseUrl: string): ChatPdf | null {
  const media = message.media;
  if (!media?.url || !isWhatsappConvertible(message)) return null;
  const url = `${baseUrl}${whatsappFilePdfPath(target.spaceId, target.clientId, message.id)}`;
  return serverPdfOf({ seq: GROUP_PDF_SEQ, at: message.at, url, jwt: target.jwt, media: { ...media, url: media.url } });
}

const HASH_SEED = 5381;
const HASH_SHIFT = 5;
const HASH_RADIX = 36;

/**
 * The working copy: one per FILE, so reopening it does not download again.
 * By URL and not by `seq`: a seq repeats in every chat, and the copy of
 * chat A's message 12 opened as chat B's (found 30/10).
 */
export function pdfCacheName(url: string): string {
  let hash = HASH_SEED;
  for (let index = 0; index < url.length; index += 1) hash = ((hash << HASH_SHIFT) + hash + url.charCodeAt(index)) >>> 0;
  return `pdf-view-${hash.toString(HASH_RADIX)}-${url.length.toString(HASH_RADIX)}.pdf`;
}

export type PdfFailure = 'protected' | 'download' | 'damaged' | 'generating' | 'expired' | 'missing';

const FAILURE_CODES: Record<string, PdfFailure> = { ERR_PDF_PROTECTED: 'protected', ERR_PDF_DOWNLOAD: 'download', ERR_PDF_GENERATING: 'generating', ERR_PDF_EXPIRED: 'expired', ERR_PDF_MISSING: 'missing' };

/** A failure as the screen says it, from the renderer's code or the download. */
export function pdfFailureFrom(error: unknown): PdfFailure {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : '';
  return FAILURE_CODES[code] ?? 'damaged';
}

/** The code a download that did not bring the PDF throws (quote-pdf, Portal f09e3dc1); null when it came. */
export function pdfDownloadCodeOf(readiness: PdfReadiness): string | null {
  if (readiness === 'ready') return null;
  if (readiness === 'failed') return 'ERR_PDF_DOWNLOAD';
  return `ERR_PDF_${readiness.toUpperCase()}`;
}

export const PDF_FAILURE_TEXT: Record<PdfFailure, string> = {
  protected: 'Este PDF tiene contraseña. Ábrelo con otra app para escribirla.',
  download: 'No se pudo descargar el PDF. Revisa tu conexión y prueba de nuevo.',
  damaged: 'No se pudo mostrar este PDF aquí. Prueba abrirlo con otra app.',
  ...PDF_READINESS_TEXT,
};

/** What the viewer says: an office document's failures point to another app, since its PDF is only a view. */
export function pdfFailureText(failure: PdfFailure, kind: ChatPdf['kind'], plan = false): string {
  if (kind !== 'office') return PDF_FAILURE_TEXT[failure];
  if (failure === 'generating') return OFFICE_PDF_TEXT.stillPreparing;
  if (failure === 'expired') return PDF_FAILURE_TEXT.expired;
  return plan ? OFFICE_PDF_TEXT.cadUnconvertible : OFFICE_PDF_TEXT.unconvertible;
}

/** The open document as the viewer holds it: `uri` is the PDF's local copy once it came. */
export type PdfHeld = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; uri: string };

export type PdfViewerFiles = { pdf: ViewerFile | null; original: ViewerFile | null; notice: string | null };

/**
 * What download, share and open-with hand (José 29/12: after converting, the PDF could not be downloaded). A
 * converted document hands its PDF from the phone once it came (the server's address needs the session), the
 * original stays apart; a chat's own PDF is itself.
 */
export function pdfViewerFiles(pdf: ChatPdf, held: PdfHeld): PdfViewerFiles {
  if (!pdf.original) return { pdf: { url: pdf.url, name: pdf.name, mime: pdf.mime }, original: null, notice: null };
  const original = { url: pdf.original.url, name: pdf.original.name, mime: pdf.original.mime };
  return convertedPdfFilesOf(original, held.status === 'ready' ? { status: 'ready', url: held.uri } : held);
}
