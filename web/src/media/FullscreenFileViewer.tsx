import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Download, ExternalLink, X } from 'lucide-react';
import { useBackCloses } from '../pwa/useBackCloses';
import { saveOnClick } from './downloadFile';

/** Prototype `.vb`: a round 40 button, on black or on the light bar. */
const ICON_BUTTON = {
  dark: 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-white transition-transform hover:bg-white/10 active:scale-90',
  light: 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface transition-transform hover:bg-outline/15 active:scale-90',
} as const;

/**
 * A file at full screen, like WhatsApp Web (José 25/11: the viewer did not
 * open the way WhatsApp's does): the name on top with its actions, the
 * document filling the rest. Escape or the close button closes it.
 *
 * One UI (José 15/12, prototype `out_o9/v5` `.pdfv`): `tone="light"` is the
 * chat's PDF — a light bar with a back arrow, the name in 15 bold and its line
 * under it, over the chat's background. The default stays black (Portal's
 * files). Both grow in from 94 % when they open (`oneui-viewer-in`).
 */
export function FullscreenFileViewer(props: {
  title: string;
  subtitle?: string;
  downloadUrl?: string;
  downloadName?: string;
  /** «Abrir en otra pestaña», where the file allows it. */
  externalUrl?: string;
  tone?: 'dark' | 'light';
  onClose: () => void;
  children: ReactNode;
}) {
  const { onClose } = props;
  useBackCloses(true, onClose);
  const tone = props.tone ?? 'dark';
  const button = ICON_BUTTON[tone];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div data-testid="visor-archivo" role="dialog" aria-label={props.title} className={`oneui-viewer-in fixed inset-0 z-50 flex flex-col ${tone === 'light' ? 'bg-chat-bg' : 'bg-black'}`}>
      <header className={tone === 'light' ? 'flex items-center gap-1.5 border-b border-outline/15 bg-background px-2 py-2.5 text-on-surface' : 'flex items-center gap-1.5 bg-gradient-to-b from-black/80 to-transparent px-2 py-2.5 text-white'}>
        <button type="button" data-testid="btn-cerrar-visor" aria-label="Cerrar" title={tone === 'light' ? 'Volver al chat' : 'Cerrar'} onClick={onClose} className={button}>
          {tone === 'light' ? <ArrowLeft size={22} /> : <X size={22} />}
        </button>
        <div className="min-w-0 flex-1">
          <p data-testid="visor-archivo-nombre" className="truncate text-[15px] font-bold">{props.title}</p>
          {props.subtitle ? <p data-testid="visor-archivo-subtitulo" className={`truncate text-xs ${tone === 'light' ? 'text-on-surface-variant' : 'text-white/75'}`}>{props.subtitle}</p> : null}
        </div>
        {props.externalUrl ? (
          <a href={props.externalUrl} target="_blank" rel="noreferrer" aria-label="Abrir en otra pestaña" title="Abrir en otra pestaña" className={button}>
            <ExternalLink size={20} />
          </a>
        ) : null}
        {props.downloadUrl ? (
          <a href={props.downloadUrl} download={props.downloadName} onClick={saveOnClick(props.downloadUrl, props.downloadName ?? 'archivo')} data-testid="pdf-descargar" aria-label="Descargar" title="Descargar" className={button}>
            <Download size={20} />
          </a>
        ) : null}
      </header>
      {/* All the width there is, like WhatsApp (José 25/11): the browser's own viewer centres the pages. */}
      <div className="flex min-h-0 flex-1 items-center justify-center">{props.children}</div>
    </div>,
    document.body,
  );
}

/** The document's frame inside the full-screen viewer: all the height there is. */
export const FULLSCREEN_FRAME_CLASS = 'h-full w-full border-0 bg-white';
/** A waiting or failure text on the black backdrop. */
export const FULLSCREEN_NOTE_CLASS = 'px-6 text-center text-sm text-white/80';
/** The same text on the light viewer (`tone="light"`). */
export const FULLSCREEN_LIGHT_NOTE_CLASS = 'px-6 text-center text-sm text-on-surface-variant';

/**
 * Prototype `.pg.sk`: a white page with grey lines and a spinner in primary,
 * while Portal answers 202 and the download retries. The lines breathe only
 * while it is on screen and only without reduced motion (`oneui-skeleton`).
 */
const SKELETON_LINES = [40, 100, 100, 92, 100, 86, 100, 100, 74, 100, 60];
export function PdfPageSkeleton(props: { testId?: string }) {
  return (
    <div className="flex h-full w-full items-start justify-center overflow-hidden p-3.5">
      <div data-testid={props.testId} role="status" aria-label="Abriendo el PDF…" className="relative aspect-[1/1.3] w-full max-w-[520px] rounded-md bg-white p-[18px] shadow-md">
        {SKELETON_LINES.map((width, index) => (
          <div key={index} className="oneui-skeleton my-[9px] h-[7px] rounded bg-outline/15" style={{ width: `${width}%` }} />
        ))}
        <span className="oneui-spin absolute left-1/2 top-1/2 -ml-[17px] -mt-[17px] h-[34px] w-[34px] rounded-full border-[3px] border-outline/20 border-t-primary" />
      </div>
    </div>
  );
}
