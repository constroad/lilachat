import { useEffect, useState } from 'react';
import { officePdfPath, OFFICE_PDF_TEXT, untilPdfReady } from '@lilachat/shared';
import { FullscreenFileViewer, FULLSCREEN_FRAME_CLASS, FULLSCREEN_LIGHT_NOTE_CLASS, PdfPageSkeleton } from '../media/FullscreenFileViewer';
import { pdfViewerSubtitle } from './viewerChrome';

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
 * viewer, at full screen like WhatsApp (25/11). Escape or the X close it.
 * `office`: a Word or Excel, shown as the PDF the server makes of it (José 25/12); `plan`: a CAD plan, the same way
 * (José 29/12). `path`: another address of that PDF (a document of the client's WhatsApp group, `whatsappFilePdfPath`).
 */
type PdfViewerProps = { jwt: string; chatId: string; seq: number; fileName: string; downloadUrl: string; subtitle?: string; office?: boolean; plan?: boolean; path?: string; onClose: () => void };

const failureText = (props: Pick<PdfViewerProps, 'office' | 'plan'>): string => {
  if (props.plan) return OFFICE_PDF_TEXT.cadUnconvertible;
  return props.office ? OFFICE_PDF_TEXT.unconvertibleWeb : 'No se pudo abrir el PDF. Descárgalo para verlo.';
};

export function PdfViewer(props: PdfViewerProps) {
  const [file, setFile] = useState<{ url: string } | 'loading' | 'failed'>('loading');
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
  return (
    // One UI (José 15/12): the light bar says «Abriendo el PDF…» while it loads, over a page skeleton.
    <FullscreenFileViewer tone="light" title={props.fileName} subtitle={loadingLine} downloadUrl={props.downloadUrl} downloadName={props.fileName} onClose={props.onClose}>
      {file === 'loading' ? <PdfPageSkeleton testId="pdf-cargando" /> : null}
      {file === 'failed' ? <p role="alert" className={FULLSCREEN_LIGHT_NOTE_CLASS}>{failureText(props)}</p> : null}
      {typeof file === 'object' ? <iframe data-testid="pdf-visor" title={props.fileName} src={file.url} className={FULLSCREEN_FRAME_CLASS} /> : null}
    </FullscreenFileViewer>
  );
}
