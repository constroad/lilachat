import { readableFileName } from './fileNames.js';
import { formatBytes } from './media.js';

/**
 * Word, Excel and other office documents in a chat (José 25/12: «cuando comparten un docx no puedo abrirlo»).
 * The server turns them into a PDF: the viewer shows it inside Obrix, and «Convertir a PDF» posts it in the
 * chat. PURE, shared by the APK, the web and the server.
 */
export type OfficeFamily = 'word' | 'sheet' | 'slides';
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

/** «Informe final.docx» → «Informe final.pdf». */
export function pdfNameOf(fileName: string | undefined): string {
  const readable = fileName ? readableFileName(fileName) : '';
  if (!readable || readable === 'archivo') return 'Documento.pdf';
  const dot = readable.lastIndexOf('.');
  return `${dot > 0 ? readable.slice(0, dot) : readable}.pdf`;
}

/** The PDF of a chat's document: `GET` shows it, `POST` posts it in the chat. */
export const officePdfPath = (chatId: string, seq: number): string => `/api/chats/${chatId}/files/${seq}/pdf`;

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
} as const;
