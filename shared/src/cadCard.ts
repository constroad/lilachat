import type { PdfReadiness } from './fileViewer.js';
import { formatBytes } from './media.js';

/**
 * The CAD file card in a chat and in the WhatsApp tab (José 29/12, prototype `cad-card`: «se ve feo… con imagen
 * rota»): a picture of the real plan made by the server, the file's line with the AutoCAD that wrote it, and «Ver
 * plano», «Convertir a PDF» (or «Ver como PDF» where nothing may be posted) and «⋯». PURE.
 * Design A (José 30/12, prototype `cad-card-v2`, «como WhatsApp»): the preview on top, the file's row with the
 * chevron «Más opciones», and two text actions split by hairlines. What each state says lives here.
 */
export type CadThumb = { version: string | null; dark: string | null; light: string | null };
export type CadThumbState = { state: 'loading' } | { state: 'ready'; thumb: CadThumb } | { state: 'none'; version: string | null };

export const CAD_CARD_TEXT = {
  view: 'Ver plano',
  convert: 'Convertir a PDF',
  viewPdf: 'Ver como PDF',
  converting: 'Convirtiendo…',
  preparing: 'Preparando vista previa…',
  none: 'Vista previa no disponible',
  kind: 'Plano CAD',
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

/** «14.6 MB · AutoCAD 2018» under the card's name, without what is not known; «Plano CAD» when nothing is. */
export function cadCardMeta(sizeBytes: number | undefined, version: string | null): string {
  return [sizeBytes !== undefined ? formatBytes(sizeBytes) : null, version].filter(Boolean).join(' · ') || CAD_CARD_TEXT.kind;
}

/** «Plano CAD · 14.6 MB · AutoCAD 2018»: the head of the options sheet, which names the kind of file first. */
export function cadSheetMetaOf(sizeBytes: number | undefined, version: string | null): string {
  const known = cadCardMeta(sizeBytes, version);
  return known === CAD_CARD_TEXT.kind ? known : `${CAD_CARD_TEXT.kind} · ${known}`;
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
 * The card's PDF action: «Convertir a PDF» posts it as a reply («Convirtiendo…» meanwhile); where nothing may be
 * posted (a WhatsApp group's channel, the WhatsApp tab) it is «Ver como PDF», which only shows it.
 */
export function cadPdfButtonOf(viewOnly: boolean, busy: boolean): { label: string; busy: boolean } {
  if (viewOnly) return { label: CAD_CARD_TEXT.viewPdf, busy: false };
  return { label: busy ? CAD_CARD_TEXT.converting : CAD_CARD_TEXT.convert, busy };
}

/** The words over the preview: on its way, or none to show; a ready picture carries none. */
export function cadPreviewTextOf(state: CadThumbState['state']): string | null {
  if (state === 'loading') return CAD_CARD_TEXT.preparing;
  return state === 'none' ? CAD_CARD_TEXT.none : null;
}

export type CadMenuItemId = 'descargar' | 'otra-app' | 'reenviar';

/**
 * «Más opciones»: only what the app can do where the card is. «Abrir con otra app» needs the phone (the APK);
 * «Reenviar», a chat that may forward it (never the WhatsApp tab, nor a secret chat).
 */
export function cadMenuItemsOf(can: { openWith: boolean; forward: boolean }): CadMenuItemId[] {
  const items: CadMenuItemId[] = ['descargar'];
  if (can.openWith) items.push('otra-app');
  if (can.forward) items.push('reenviar');
  return items;
}

export type CadMoreTriggers = { revealOnHover: boolean; contextMenu: boolean; longPress: boolean };

/**
 * What opens «Más opciones» besides its chevron. The web: a right click, and the chevron only on hover or focus where
 * there is a mouse. The APK: a long press, but only where it does not already select the message (in a chat it does:
 * replying, deleting or starring a plan go through the selection).
 */
export function cadMoreTriggersOf(at: { platform: 'web' | 'apk'; selectable: boolean }): CadMoreTriggers {
  const web = at.platform === 'web';
  return { revealOnHover: web, contextMenu: web, longPress: !web && !at.selectable };
}
