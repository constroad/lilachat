import { pdfNameOf } from './officeDocs.js';

/**
 * What the viewer's download, share and open-with hand for a Word, Excel or plan shown as the server's PDF
 * (José 29/12: after converting, the PDF could not be downloaded). Once the PDF is in hand they hand the PDF,
 * named after the document; the original stays one menu entry away. PURE.
 */

export type ViewerFile = { url: string; name: string; mime?: string };

/** The PDF as the viewer holds it: `url` is the local copy (APK) or the blob (web) once it came. */
export type ConvertedPdfState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; url: string };

export type ConvertedPdfFiles = {
  /** null while it is not in hand: the buttons then offer only the original. */
  pdf: ViewerFile | null;
  original: ViewerFile;
  /** Why the PDF cannot be handed yet; null when it can. */
  notice: string | null;
};

export const CONVERTED_PDF_TEXT = {
  preparing: 'El PDF todavía se está preparando. Mientras tanto puedes usar el original.',
  failed: 'No se pudo convertir a PDF. Puedes usar el original.',
  downloadPdf: 'Descargar PDF',
} as const;

const PDF_MIME = 'application/pdf';

export function convertedPdfFilesOf(original: ViewerFile, state: ConvertedPdfState): ConvertedPdfFiles {
  if (state.status === 'ready' && state.url) {
    return { pdf: { url: state.url, name: pdfNameOf(original.name), mime: PDF_MIME }, original, notice: null };
  }
  const notice = state.status === 'failed' ? CONVERTED_PDF_TEXT.failed : CONVERTED_PDF_TEXT.preparing;
  return { pdf: null, original, notice };
}

/** «Planta típica.dwg» → «(.dwg)»; empty when the name has no extension. */
function extensionTag(name: string): string {
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || dot === name.length - 1) return '';
  return ` (.${name.slice(dot + 1).toLowerCase()})`;
}

/** The honest labels of the actions that hand the original document, not the PDF. */
export function originalActionLabels(name: string): { download: string; share: string; open: string } {
  const tag = extensionTag(name.trim());
  return { download: `Descargar original${tag}`, share: `Compartir original${tag}`, open: 'Abrir original con otra app' };
}
