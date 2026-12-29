import type { PdfReadiness } from './fileViewer.js';
import { formatBytes } from './media.js';

/**
 * The CAD file card in a chat and in the WhatsApp tab (José 29/12, prototype `cad-card`: «se ve feo… con imagen
 * rota»): a picture of the real plan made by the server, the file's line with the AutoCAD that wrote it, and «Ver
 * plano», «Convertir a PDF» (or «Ver como PDF» where nothing may be posted) and «⋯». PURE.
 */
export type CadThumb = { version: string | null; dark: string | null; light: string | null };
export type CadThumbState = { state: 'loading' } | { state: 'ready'; thumb: CadThumb } | { state: 'none'; version: string | null };

export const CAD_CARD_TEXT = {
  view: 'Ver plano',
  convert: 'Convertir a PDF',
  viewPdf: 'Ver como PDF',
  converting: 'Convirtiendo…',
  viewOnlyNote: 'El PDF solo se ve aquí: no se envía al grupo.',
  preparing: 'Preparando vista previa…',
  none: 'Plano CAD · toca para verlo',
  more: 'Más opciones',
  openWith: 'Abrir con otra app',
  forward: 'Reenviar',
  download: (extension: string) => `Descargar original (.${extension.toLowerCase()})`,
} as const;

/** The AutoCAD release behind each file format code (a DWG's first 6 bytes, a DXF's `$ACADVER`). */
const RELEASES: Record<string, string> = {
  AC1032: 'AutoCAD 2018',
  AC1027: 'AutoCAD 2013',
  AC1024: 'AutoCAD 2010',
  AC1021: 'AutoCAD 2007',
  AC1018: 'AutoCAD 2004',
  AC1015: 'AutoCAD 2000',
  AC1014: 'AutoCAD R14',
  AC1012: 'AutoCAD R13',
  AC1009: 'AutoCAD R12',
  AC1006: 'AutoCAD R10',
};
const DXF_VERSION = /\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*(AC\d{4})/;

/** Which AutoCAD wrote the file, from its first bytes as text (a DWG's header, or a DXF's HEADER section). */
export function cadVersionOf(head: string): string | null {
  const code = head.startsWith('AC') ? head.slice(0, 6) : DXF_VERSION.exec(head)?.[1];
  return code ? RELEASES[code] ?? null : null;
}

/** «Plano CAD · 14.6 MB · AutoCAD 2018», without what is not known. */
export function cadCardMeta(sizeBytes: number | undefined, version: string | null): string {
  return ['Plano CAD', sizeBytes !== undefined ? formatBytes(sizeBytes) : null, version].filter(Boolean).join(' · ');
}

const PICTURE = /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/;
const pictureOf = (value: unknown): string | null => (typeof value === 'string' && PICTURE.test(value) ? value : null);

/** The server's answer for a card, checked: only inline WebP or PNG pictures, never an address. */
export function cadThumbOf(body: unknown): CadThumb | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  return { version: typeof raw.version === 'string' ? raw.version : null, dark: pictureOf(raw.dark), light: pictureOf(raw.light) };
}

export const cadThumbPath = (chatId: string, seq: number): string => `/api/chats/${chatId}/files/${seq}/plan-thumb`;
export const whatsappFileThumbPath = (spaceId: string, clientId: string, messageId: string): string =>
  `/api/workspaces/${spaceId}/clients/${clientId}/whatsapp/files/${messageId}/plan-thumb`;

/** What the card draws once the server answered (or gave up): the picture, or the clean tile with what is known. */
export function cadThumbStateOf(answer: { readiness: PdfReadiness; body: unknown }): CadThumbState {
  const thumb = answer.readiness === 'ready' ? cadThumbOf(answer.body) : null;
  if (thumb && (thumb.dark || thumb.light)) return { state: 'ready', thumb };
  return { state: 'none', version: thumb?.version ?? null };
}

/**
 * The card's PDF button: «Convertir a PDF» posts it as a reply; where nothing may be posted (a WhatsApp group's channel,
 * the WhatsApp tab) it is «Ver como PDF», with the note that it stays here.
 */
export function cadPdfButtonOf(viewOnly: boolean, busy: boolean): { label: string; busy: boolean; note?: string } {
  return viewOnly ? { label: CAD_CARD_TEXT.viewPdf, busy: false, note: CAD_CARD_TEXT.viewOnlyNote } : { label: CAD_CARD_TEXT.convert, busy };
}
