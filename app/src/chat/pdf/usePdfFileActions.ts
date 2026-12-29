import { CONVERTED_PDF_TEXT, originalActionLabels, type ViewerFile } from '@lilachat/shared';
import { Alert } from '../../ui/ask/alert';
import { downloadToPhone } from '../fileActions';
import { abrirConOtraApp, shareFile } from '../guardarYCompartir';
import { pdfViewerFiles, type ChatPdf, type PdfHeld } from './pdfSource';
import type { PdfDocumentState } from './usePdfDocument';

type FileAction = 'download' | 'share' | 'open';

const heldOf = (document: PdfDocumentState): PdfHeld => (document.status === 'ready' ? { status: 'ready', uri: document.uri } : document);

/**
 * The viewer's download, share and open-with (José 29/12: after converting, the PDF could not be downloaded). A
 * converted Word, Excel or plan hands its PDF, named after it, from the phone's copy; download also offers the
 * original. While the PDF is not in hand, each button says why and offers the original.
 */
export function usePdfFileActions(pdf: ChatPdf | null, document: PdfDocumentState, onError: (reason: string) => void) {
  const files = pdf && !pdf.awaited ? pdfViewerFiles(pdf, heldOf(document)) : null;

  const run = async (action: FileAction, file: ViewerFile) => {
    if (!pdf) return;
    onError('');
    const target = { url: file.url, cuando: new Date(pdf.at), mime: file.mime, seq: pdf.seq, nombre: file.name };
    if (action === 'download') return downloadToPhone(target, onError);
    const done = action === 'share' ? await shareFile(target) : await abrirConOtraApp(target);
    if (!done.ok) onError(done.motivo);
  };

  /** No PDF in hand yet (or ever): the reason, and the original under its honest name. */
  const offerOriginal = (action: FileAction, original: ViewerFile, notice: string) => {
    Alert.alert(notice, undefined, [
      { text: 'Cancelar', style: 'cancel' },
      { text: originalActionLabels(original.name)[action], onPress: () => void run(action, original) },
    ]);
  };

  const act = (action: FileAction) => {
    if (!files) return;
    if (files.pdf && files.original && action === 'download') return offerBoth(files.pdf, files.original);
    if (files.pdf) return void run(action, files.pdf);
    if (files.original && files.notice) offerOriginal(action, files.original, files.notice);
  };

  const offerBoth = (converted: ViewerFile, original: ViewerFile) => {
    Alert.alert('Descargar', converted.name, [
      { text: 'Cancelar', style: 'cancel' },
      { text: originalActionLabels(original.name).download, onPress: () => void run('download', original) },
      { text: CONVERTED_PDF_TEXT.downloadPdf, onPress: () => void run('download', converted) },
    ]);
  };

  /** The failure screen's button: with no PDF, it opens the original, and says so. */
  const openLabel = files?.original && !files.pdf ? originalActionLabels(files.original.name).open : 'Abrir con otra app';
  const openOriginalNow = () => {
    const file = files?.pdf ?? files?.original;
    if (file) void run('open', file);
  };

  return { download: () => act('download'), share: () => act('share'), openOutside: () => act('open'), openLabel, openOriginalNow, canShare: Boolean(files?.original) };
}
