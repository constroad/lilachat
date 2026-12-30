import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { FileText, Film, Image as ImageIcon, Play } from 'lucide-react';
import { galleryIndexOf, galleryOf, mimeOf, openingOf, PDF_READINESS_TEXT, untilPdfReady, type PdfReadiness, type ViewableFile } from '@lilachat/shared';
import { PhotoViewer } from '../../chat/VisorDeFotos';
import type { MensajeEnPantalla } from '../../chat/types';
import { FullscreenFileViewer, FULLSCREEN_FRAME_CLASS, FULLSCREEN_NOTE_CLASS } from '../../media/FullscreenFileViewer';
import { useThumbCandidate } from './useThumbCandidate';

type Session = { files: ViewableFile[]; url: string; /** Position in the gallery: several files may share an address. */ at: number; action?: ViewerAction; removal?: ViewerRemoval; footerOf?: ViewerFooter };
/** What goes under the photo on screen, by its url: «Antes / Después» in a service's Drive (José 08/11). */
export type ViewerFooter = (url: string) => ReactNode;
/** A PDF whose address is still being asked: the viewer is already open with its name. `onClose`: the person left before it came. */
export type AwaitedPdf = { name: string; onClose: () => void };
/** `url`: the file on screen when it was pressed (José 25/12: «Enviar al grupo» of that photo). */
export type ViewerAction = { label: string; onPress: (url: string) => void };
/** «Eliminar» of the viewer: it always asks about the file on screen. `remove` says whether it went ahead. */
/** `remove` answers once the person confirmed in the app's own dialog (José 27/11): true closes the viewer. */
export type ViewerRemoval = { canRemove: (url: string) => boolean; remove: (url: string) => Promise<boolean> };

/** A Portal file as the chat's viewer reads a photo: it only needs the file, its name and a day. */
const asMessage = (file: ViewableFile, index: number): MensajeEnPantalla => ({
  chatId: 'portal',
  seq: index + 1,
  senderId: '',
  clientKey: file.url,
  kind: mimeOf(file).startsWith('video/') ? 'video' : 'image',
  body: file.name,
  media: { url: file.url, mime: mimeOf(file), fileName: file.name, ...(file.thumbUrl ? { thumbUrl: file.thumbUrl } : {}) },
  at: file.when && !Number.isNaN(Date.parse(file.when)) ? file.when : new Date().toISOString(),
});

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const FAILED_TEXT = 'No se pudo mostrar el PDF aquí. Ábrelo en otra pestaña.';

type PdfView = { state: 'checking' } | { state: 'ready'; src: string } | { state: Exclude<PdfReadiness, 'ready'> };

/**
 * The PDF from memory (31/10): Portal and lila send their files SAMEORIGIN, so a
 * frame of their URL is refused; fetched (they allow CORS for Lilachat) it shows
 * as `blob:`. A quote's PDF answers 202 while it is generated: asked again.
 */
function usePdfFromMemory(url: string): PdfView {
  const [view, setView] = useState<PdfView>({ state: 'checking' });
  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    let last: Response | null = null;
    const ask = async () => {
      last = await fetch(url);
      return { status: last.status, retryAfter: last.headers.get('Retry-After') };
    };
    const show = async (readiness: PdfReadiness) => {
      if (readiness !== 'ready' || !last) return setView({ state: readiness === 'ready' ? 'failed' : readiness });
      const blob = await last.blob();
      if (!alive) return;
      objectUrl = URL.createObjectURL(blob);
      setView({ state: 'ready', src: objectUrl });
    };
    setView({ state: 'checking' });
    if (!url) return;
    void untilPdfReady(ask, pause)
      .then((readiness) => (alive ? show(readiness) : undefined))
      .catch(() => alive && setView({ state: 'failed' }));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);
  return view;
}

function PdfFrame(props: { file: ViewableFile; view: PdfView }) {
  const { view } = props;
  if (view.state === 'ready') return <iframe data-testid="pdf-visor" title={props.file.name} src={view.src} className={FULLSCREEN_FRAME_CLASS} />;
  if (view.state === 'checking') return <div data-testid="pdf-preparando" className="grid h-full w-full animate-pulse place-items-center rounded-md bg-white/10 text-sm text-white/80">Abriendo el PDF…</div>;
  return <p data-testid="pdf-no-disponible" className={FULLSCREEN_NOTE_CLASS}>{view.state === 'failed' ? FAILED_TEXT : PDF_READINESS_TEXT[view.state]}</p>;
}

/** Portal's PDF inside Lilachat, at full screen like WhatsApp (25/11): the browser's own viewer in a frame (from memory: `download` is ignored across origins). */
function PortalPdf(props: { file: ViewableFile; onClose: () => void }) {
  const view = usePdfFromMemory(props.file.url);
  const saved = view.state === 'ready' ? view.src : props.file.url || undefined;
  return (
    <FullscreenFileViewer title={props.file.name} downloadUrl={saved} downloadName={props.file.name} externalUrl={props.file.url || undefined} onClose={props.onClose}>
      <PdfFrame file={props.file} view={view} />
    </FullscreenFileViewer>
  );
}

/**
 * Opens a Portal file inside Lilachat on the web (José 30/10 night: «sigue sin
 * abrir el visor, solo abre la url»): photos and videos in the chat's viewer,
 * swiping among `siblings`; a PDF in its own viewer; the rest in a new tab.
 */
export function usePortalFileViewer() {
  const [session, setSession] = useState<Session | null>(null);
  const [pdf, setPdf] = useState<ViewableFile | null>(null);
  const [awaited, setAwaited] = useState<AwaitedPdf | null>(null);
  const open = useCallback((file: ViewableFile, siblings?: readonly ViewableFile[], action?: ViewerAction, removal?: ViewerRemoval, footerOf?: ViewerFooter) => {
    const opening = openingOf(mimeOf(file));
    setAwaited(null);
    if (opening === 'gallery') return setSession({ files: galleryOf(siblings ?? [file]), url: file.url, at: galleryIndexOf(galleryOf(siblings ?? [file]), file), ...(removal ? { removal } : {}), ...(footerOf ? { footerOf } : {}), ...(action ? { action } : {}) });
    if (opening === 'pdf') return setPdf(file);
    window.open(file.url, '_blank', 'noopener');
  }, []);
  const photos = useMemo(() => (session ? session.files.map(asMessage) : []), [session]);
  const index = session && photos[session.at]?.media?.url === session.url ? session.at : photos.findIndex((photo) => photo.media?.url === session?.url);
  const removeShown = session?.removal?.canRemove(session.url) ? () => { void session.removal?.remove(session.url).then((removed) => removed && setSession(null)); } : undefined;
  // The same viewer before and after the address comes: it does not close and open again.
  const shownPdf = pdf ?? (awaited ? { url: '', name: awaited.name, mime: 'application/pdf' } : null);
  const closePdf = () => {
    setPdf(null);
    setAwaited(null);
    if (!pdf) awaited?.onClose();
  };
  const viewer: ReactNode = (
    <>
      {session && index >= 0 ? <PhotoViewer fotos={photos} indice={index} onCambiar={(next) => setSession({ ...session, url: photos[next]?.media?.url ?? session.url, at: photos[next] ? next : session.at })} onCerrar={() => setSession(null)} {...(removeShown ? { onRemove: removeShown } : {})} {...(session.action ? { action: { label: session.action.label, onPress: () => { setSession(null); session.action?.onPress(session.url); } } } : {})} footer={session.footerOf?.(session.url)} /> : null}
      {shownPdf ? <PortalPdf file={shownPdf} onClose={closePdf} /> : null}
    </>
  );
  /** Opens the PDF viewer before the file is known; `open` then puts the file in it, `null` closes it. */
  return { open, awaitPdf: setAwaited, viewer };
}

/**
 * The file's thumbnail (José 30/10 night asked why it did not show the
 * thumbnail): the photo itself or its preview, a video's frame with a play
 * mark, a PDF and any other file as a tile.
 */
export function FileThumb(props: { file: ViewableFile; size?: number }) {
  const size = props.size ?? 44;
  const mime = mimeOf(props.file);
  const box = { width: size, height: size };
  const thumb = useThumbCandidate(props.file);
  const preview = thumb.src;
  if (preview) {
    return (
      <span className="relative block shrink-0 overflow-hidden rounded-lg bg-background" style={box}>
        <img key={preview} src={preview} alt="" loading="lazy" decoding="async" onError={thumb.onError} className={`h-full w-full object-cover ${mime === 'application/pdf' ? 'object-top' : ''}`} />
        {mime.startsWith('video/') ? <span className="absolute inset-0 grid place-items-center bg-black/25 text-white"><Play size={16} fill="currentColor" /></span> : null}
      </span>
    );
  }
  const tile = mime === 'application/pdf' ? { Icon: FileText, label: 'PDF', tone: 'bg-error/[0.08] text-error' } : mime.startsWith('video/') ? { Icon: Film, label: '', tone: 'bg-primary/10 text-primary' } : mime.startsWith('image/') ? { Icon: ImageIcon, label: '', tone: 'bg-primary/10 text-primary' } : { Icon: FileText, label: '', tone: 'bg-background text-on-surface-variant' };
  return (
    <span className={`grid shrink-0 place-items-center rounded-lg ${tile.tone}`} style={box}>
      <span className="flex flex-col items-center">
        <tile.Icon size={18} />
        {tile.label ? <span className="text-[9px] font-bold">{tile.label}</span> : null}
      </span>
    </span>
  );
}
