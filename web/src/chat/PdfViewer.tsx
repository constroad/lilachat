import { useEffect, useState } from 'react';
import { PDF_MIN_ZOOM, convertedPdfFilesOf, CONVERTED_PDF_TEXT, officePdfPath, OFFICE_PDF_TEXT, originalActionLabels, untilPdfReady } from '@lilachat/shared';
import { FullscreenFileViewer, type ViewerDownload, FULLSCREEN_FRAME_CLASS, FULLSCREEN_LIGHT_NOTE_CLASS, PdfPageSkeleton } from '../media/FullscreenFileViewer';
import { pdfViewerSubtitle } from './viewerChrome';
import { usePdfJsDocument, type PdfJsDocument } from './pdf/pdfJs';
import { PdfPagesWeb } from './pdf/PdfPagesWeb';
import { PdfZoomPill } from './pdf/PdfZoomPill';

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The PDF's bytes; a Word's conversion answers 202 until it is ready, and is asked again as it says. */
async function fetchPdf(path: string, jwt: string): Promise<Blob> {
  let last: Response | null = null;
  const readiness = await untilPdfReady(async () => {
    last = await fetch(path, { headers: { Authorization: `Bearer ${jwt}` } });
    return { status: last.status, retryAfter: last.headers.get('Retry-After') };
  }, pause);
  const response = last as Response | null;
  if (readiness !== 'ready' || !response) throw new Error(`HTTP ${response?.status ?? 0}`);
  return response.blob();
}

/**
 * A chat's PDF inside the web (José, 21/10: there was no viewer, it opened
 * another tab). It comes through Lilachat (`GET /api/chats/:id/files/:seq`,
 * which checks membership) and is shown from memory, in the browser's own PDF
 * viewer, at full screen like WhatsApp (25/11). Escape or the X close it. Since José 29/12 the pages are drawn by
 * pdf.js, with zoom up to 1600 % (the browser's viewer stopped short of reading a plan); if pdf.js cannot open it,
 * the browser's viewer shows it as before.
 * `office`: a Word or Excel, shown as the PDF the server makes of it (José 25/12); `plan`: a CAD plan, the same way
 * (José 29/12). `path`: another address of that PDF (a document of the client's WhatsApp group, `whatsappFilePdfPath`).
 */
type PdfViewerProps = { jwt: string; chatId: string; seq: number; fileName: string; downloadUrl: string; subtitle?: string; office?: boolean; plan?: boolean; path?: string; onClose: () => void };

const failureText = (props: Pick<PdfViewerProps, 'office' | 'plan'>): string => {
  if (props.plan) return OFFICE_PDF_TEXT.cadUnconvertible;
  return props.office ? OFFICE_PDF_TEXT.unconvertibleWeb : 'No se pudo abrir el PDF. Descárgalo para verlo.';
};

type HeldPdf = { url: string } | 'loading' | 'failed';

/**
 * What «Descargar» saves (José 29/12: after converting, the PDF could not be downloaded): a converted document's PDF
 * from memory, named after it, with the original apart; until the PDF is in hand, only the original, said so.
 */
function downloadsOf(props: Pick<PdfViewerProps, 'office' | 'fileName' | 'downloadUrl'>, file: HeldPdf): { main: ViewerDownload; original?: ViewerDownload } {
  if (!props.office) return { main: { url: props.downloadUrl, name: props.fileName, label: 'Descargar' } };
  const original = { url: props.downloadUrl, name: props.fileName };
  const labels = originalActionLabels(props.fileName);
  const files = convertedPdfFilesOf(original, typeof file === 'object' ? { status: 'ready', url: file.url } : { status: file });
  if (!files.pdf) return { main: { ...original, label: labels.download } };
  return { main: { url: files.pdf.url, name: files.pdf.name, label: CONVERTED_PDF_TEXT.downloadPdf }, original: { ...original, label: labels.download } };
}

/**
 * The PDF in hand: its pages drawn by pdf.js (`pdf-visor`, with the blob's address), the page skeleton while it
 * opens, and the browser's own viewer if pdf.js cannot open it.
 */
function PdfBody(props: { url: string; title: string; drawn: PdfJsDocument; zoom: number; onZoom: (target: number) => void }) {
  const { drawn } = props;
  return (
    <div data-testid="pdf-visor" data-src={props.url} className="flex h-full w-full items-center justify-center">
      {drawn.status === 'loading' ? <PdfPageSkeleton testId="pdf-dibujando" /> : null}
      {drawn.status === 'ready' ? <PdfPagesWeb document={drawn.document} pages={drawn.pages} zoom={props.zoom} onZoom={props.onZoom} testId="pdf-paginas" src={props.url} /> : null}
      {drawn.status === 'failed' ? <iframe data-testid="pdf-visor-navegador" title={props.title} src={props.url} className={FULLSCREEN_FRAME_CLASS} /> : null}
    </div>
  );
}

export function PdfViewer(props: PdfViewerProps) {
  const [file, setFile] = useState<HeldPdf>('loading');
  const path = props.path ?? (props.office ? officePdfPath(props.chatId, props.seq) : `/api/chats/${props.chatId}/files/${props.seq}`);
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    void fetchPdf(path, props.jwt)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (alive) setFile({ url: objectUrl });
      })
      .catch((error: unknown) => {
        console.warn('[pdf] could not open:', error instanceof Error ? error.message : error);
        if (alive) setFile('failed');
      });
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [props.jwt, path]);
  const loadingLine = props.office && file === 'loading' ? OFFICE_PDF_TEXT.preparing : pdfViewerSubtitle(file === 'loading' || file === 'failed' ? file : 'ready', props.subtitle);
  const downloads = downloadsOf(props, file);
  const [zoom, setZoom] = useState<number>(PDF_MIN_ZOOM);
  const drawn = usePdfJsDocument(typeof file === 'object' ? file.url : null);
  const tools = drawn.status === 'ready' && typeof file === 'object' ? <PdfZoomPill zoom={zoom} onZoom={setZoom} /> : undefined;
  return (
    // One UI (José 15/12): the light bar says «Abriendo el PDF…» while it loads, over a page skeleton.
    <FullscreenFileViewer tone="light" title={props.fileName} subtitle={loadingLine} download={downloads.main} originalDownload={downloads.original} tools={tools} onClose={props.onClose}>
      {file === 'loading' ? <PdfPageSkeleton testId="pdf-cargando" /> : null}
      {file === 'failed' ? <p role="alert" className={FULLSCREEN_LIGHT_NOTE_CLASS}>{failureText(props)}</p> : null}
      {typeof file === 'object' ? <PdfBody url={file.url} title={props.fileName} drawn={drawn} zoom={zoom} onZoom={setZoom} /> : null}
    </FullscreenFileViewer>
  );
}
