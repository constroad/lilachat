import { readableFileName } from './fileNames.js';
import { formatBytes } from './media.js';

/**
 * Word, Excel and other office documents in a chat (José 25/12: «cuando comparten un docx no puedo abrirlo»).
 * The server turns them into a PDF: the viewer shows it inside Obrix, and «Convertir a PDF» posts it in the
 * chat. PURE, shared by the APK, the web and the server.
 * A CAD plan (DWG, DXF) goes the same way since José 29/12 («si me envían un archivo cad, ¿puedo convertirlo en PDF?»):
 * the server draws its model space on one page (`server/src/officePdf/cadPdf.ts`).
 */
export type OfficeFamily = 'word' | 'sheet' | 'slides' | 'cad';
type OfficeMediaLike = { mime?: string; fileName?: string };

const FAMILY_BY_EXTENSION: Record<string, OfficeFamily> = {
  docx: 'word',
  doc: 'word',
  odt: 'word',
  rtf: 'word',
  xlsx: 'sheet',
  xls: 'sheet',
  ods: 'sheet',
  csv: 'sheet',
  pptx: 'slides',
  ppt: 'slides',
  odp: 'slides',
  dwg: 'cad',
  dxf: 'cad',
};

const EXTENSION_BY_MIME: Record<string, string> = {
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/rtf': 'rtf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'text/csv': 'csv',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'image/vnd.dwg': 'dwg',
  'image/x-dwg': 'dwg',
  'application/acad': 'dwg',
  'application/dwg': 'dwg',
  'image/vnd.dxf': 'dxf',
  'image/x-dxf': 'dxf',
  'application/dxf': 'dxf',
};

/** What the server converts with its own code; the rest needs LibreOffice on the machine. */
const WITHOUT_OFFICE = new Set(['docx', 'xlsx', 'csv']);

/** The heaviest document the server converts: a bigger one is opened with another app. */
export const OFFICE_CONVERT_MAX_BYTES = 25 * 1024 * 1024;

/** The document's format by its name first (the phone often says `octet-stream`), then by its type. */
export function officeExtensionOf(media: OfficeMediaLike): string | null {
  const name = readableFileName(media.fileName);
  const byName = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
  if (FAMILY_BY_EXTENSION[byName]) return byName;
  return EXTENSION_BY_MIME[(media.mime ?? '').toLowerCase()] ?? null;
}

export const isOfficeDocument = (media: OfficeMediaLike): boolean => officeExtensionOf(media) !== null;

export const officeFamilyOf = (extension: string): OfficeFamily | null => FAMILY_BY_EXTENSION[extension] ?? null;

export const convertsWithoutOffice = (extension: string): boolean => WITHOUT_OFFICE.has(extension);

export const isCadExtension = (extension: string): boolean => FAMILY_BY_EXTENSION[extension] === 'cad';

/** A DWG or DXF plan, by its name or its type. */
export const isCadDocument = (media: OfficeMediaLike): boolean => isCadExtension(officeExtensionOf(media) ?? '');

/** «Informe final.docx» → «Informe final.pdf». */
export function pdfNameOf(fileName: string | undefined): string {
  const readable = fileName ? readableFileName(fileName) : '';
  if (!readable || readable === 'archivo') return 'Documento.pdf';
  const dot = readable.lastIndexOf('.');
  return `${dot > 0 ? readable.slice(0, dot) : readable}.pdf`;
}

/** The PDF of a chat's document: `GET` shows it, `POST` posts it in the chat. */
export const officePdfPath = (chatId: string, seq: number): string => `/api/chats/${chatId}/files/${seq}/pdf`;

/** The PDF of a file the client's WhatsApp group sent, read by an admin in the channel's tab (José 29/12): view only. */
export const whatsappFilePdfPath = (spaceId: string, clientId: string, messageId: string): string =>
  `/api/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/whatsapp/files/${messageId}/pdf`;

/** The plan model of a chat's DWG or DXF, for the viewer (José 29/12: «si toco un elemento, ¿no tengo detalle de él?»). */
export const cadPlanPath = (chatId: string, seq: number): string => `/api/chats/${chatId}/files/${seq}/plan`;

/** The plan model of a DWG or DXF the client's WhatsApp group sent, read in the channel's tab: view only. */
export const whatsappFilePlanPath = (spaceId: string, clientId: string, messageId: string): string =>
  `/api/workspaces/${spaceId}/clients/${encodeURIComponent(clientId)}/whatsapp/files/${messageId}/plan`;

const KEY_RADIX = 36;
/** The `clientKey` of one «Convertir a PDF» tap: the server's retry check posts it once. */
export const officePdfClientKey = (seq: number, at: number): string => `office-pdf-${seq}-${at.toString(KEY_RADIX)}`;

/** Too heavy to convert, said with both sizes; `null` when it fits or its size is unknown. */
export function officeSizeProblem(sizeBytes: number | undefined): string | null {
  if (sizeBytes === undefined || sizeBytes <= OFFICE_CONVERT_MAX_BYTES) return null;
  return `Ese documento pesa ${formatBytes(sizeBytes)} y el máximo para convertir es ${formatBytes(OFFICE_CONVERT_MAX_BYTES)}.`;
}

export const OFFICE_PDF_TEXT = {
  action: 'Convertir a PDF',
  converting: 'Convirtiendo a PDF…',
  preparing: 'Preparando el documento…',
  unconvertible: 'No se pudo preparar este documento para verlo aquí. Ábrelo con otra app.',
  unconvertibleWeb: 'No se pudo preparar este documento para verlo aquí. Descárgalo para abrirlo.',
  stillPreparing: 'El documento sigue preparándose. Prueba de nuevo en un momento.',
  cadUnconvertible: 'No se pudo convertir este plano. Descárgalo para verlo.',
  /** José 29/12: in a WhatsApp group's channel the PDF is only seen; posting it there would send it to the group. */
  groupViewOnly: 'En el canal de un grupo de WhatsApp el PDF solo se ve aquí: no se envía al grupo.',
} as const;

/** The plan viewer's words (José 29/12). */
export const CAD_PLAN_TEXT = {
  preparing: 'Preparando el plano…',
  stillPreparing: 'El plano sigue preparándose. Prueba de nuevo en un momento.',
  unopenable: 'No se pudo abrir este plano aquí. Ábrelo con otra app.',
  empty: 'Este plano no tiene nada que dibujar.',
  notCad: 'Ese archivo no es un plano DWG o DXF.',
  tooMany: 'Abriste muchos planos seguidos. Prueba en un minuto.',
} as const;

