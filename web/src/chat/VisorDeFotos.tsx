import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, Download, Forward, PictureInPicture2, Sticker, Trash2, X } from 'lucide-react';
import { formatClock, formatDayLabel, savedFileName } from '@lilachat/shared';
import type { MensajeEnPantalla } from './types';
import { openMiniPlayer } from '../media/miniPlayer';
import { TouchStage } from '../media/TouchStage';
import { stripScrollFor, viewerPosition } from './viewerChrome';
import { VIEWER_BUTTON, ViewerVideo } from './ViewerVideo';
import { useBackCloses } from '../pwa/useBackCloses';
import { saveOnClick } from '../media/downloadFile';

function ViewerAction({ action }: { action: { label: string; onPress: () => void } }) {
  return (
    <button type="button" data-testid="visor-accion" onClick={action.onPress} className="mx-auto mb-6 flex h-12 items-center rounded-full bg-white px-6 text-[15px] font-semibold text-black transition-transform hover:bg-white/90 active:scale-95">
      {action.label}
    </button>
  );
}

/**
 * Las fotos del chat a pantalla completa (W2), como WhatsApp Web: flechas (y
 * las del teclado) para pasar a la anterior o la siguiente, Escape para salir y
 * un botón para bajarla. Antes la foto se abría en otra pestaña.
 *
 * One UI (José 15/12, prototype `out_o9/v5` `viewer()`): black, the bar on top
 * fades from black to clear with round 40 buttons (close on the left), the
 * strip of 44 px thumbnails with the one in sight ringed, and it grows in
 * from 94 % when it opens (`oneui-viewer-in`).
 */
export function PhotoViewer(props: { fotos: MensajeEnPantalla[]; indice: number; onCambiar: (indice: number) => void; onCerrar: () => void; /** Takes the photo on screen out, where the opener allows it. */ onRemove?: () => void; /** A GIF of the chat becomes my animated sticker (pending 37); absent in a secret chat. */ onMakeSticker?: (foto: MensajeEnPantalla) => void; /** «Reenviar» to another chat or channel (José 06/12); absent where the message menu would not offer it. */ onForward?: (foto: MensajeEnPantalla) => void; /** A form's option seen in the viewer: «Elegir esta lectura» (design h-03). */ action?: { label: string; onPress: () => void }; /** What the opener adds under the photo on screen: «Antes / Después» in a service's Drive. */ footer?: ReactNode }) {
  useBackCloses(true, props.onCerrar);
  const { fotos, indice, onCambiar, onCerrar } = props;
  const foto = fotos[indice];
  const video = useRef<HTMLVideoElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [bare, setBare] = useState(false);
  useEffect(() => {
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onCerrar();
      if (evento.key === 'ArrowLeft' && indice > 0) onCambiar(indice - 1);
      if (evento.key === 'ArrowRight' && indice < fotos.length - 1) onCambiar(indice + 1);
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [indice, fotos.length, onCambiar, onCerrar]);
  if (!foto?.media?.url) return null;
  const isVideo = Boolean(foto.media.mime?.startsWith('video/'));
  const position = viewerPosition({ index: indice, total: fotos.length, video: isVideo });
  // A tap on the photo leaves it alone on the black, as in the app; a video keeps its bars.
  const bars = `relative z-10 transition-opacity duration-150 ${bare && !isVideo ? 'pointer-events-none opacity-0' : 'opacity-[var(--viewer-fade,1)]'}`;
  return (
    <div data-testid="visor-fotos" role="dialog" aria-label="Foto" ref={root} className="oneui-viewer-in fixed inset-0 z-40 flex flex-col overflow-clip">
      {/* The black goes as the photo is dragged out, and the chat shows behind. */}
      <div aria-hidden className="absolute inset-0 bg-black transition-opacity duration-100 opacity-[var(--viewer-fade,1)]" />
      <header className={`${bars} flex items-center gap-1.5 bg-gradient-to-b from-black/80 to-transparent px-2 pb-2.5 pt-[calc(12px+env(safe-area-inset-top))] text-white`}>
        <button type="button" aria-label="Cerrar" title="Cerrar" onClick={onCerrar} className={VIEWER_BUTTON}>
          <X size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <p data-testid="visor-fecha" className="truncate text-[15px] font-bold">{`${formatDayLabel(foto.at)}, ${formatClock(foto.at)}`}</p>
          {position ? <p data-testid="visor-posicion" className="truncate text-[12px] text-white/75">{position}</p> : null}
        </div>
        {props.onMakeSticker && foto.media.mime === 'image/gif' ? (
          <button type="button" data-testid="visor-gif-a-sticker" onClick={() => props.onMakeSticker?.(foto)} className="flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-bold text-white transition-transform hover:bg-white/10 active:scale-95">
            <Sticker size={18} />
            Convertir en sticker animado
          </button>
        ) : null}
        <a data-testid="visor-descargar" href={foto.media.url} onClick={saveOnClick(foto.media.url, savedFileName(foto.media, Date.parse(foto.at)))} aria-label="Descargar" title="Descargar" className={VIEWER_BUTTON}>
          <Download size={20} />
        </a>
        <ViewerMediaActions foto={foto} video={video} onForward={props.onForward} onCerrar={onCerrar} className={VIEWER_BUTTON} />
        {props.onRemove ? (
          <button type="button" data-testid="visor-eliminar" aria-label="Eliminar" title="Eliminar" onClick={props.onRemove} className={VIEWER_BUTTON}>
            <Trash2 size={20} />
          </button>
        ) : null}
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center pb-2">
        {indice > 0 ? (
          <button type="button" aria-label="Foto anterior" onClick={() => onCambiar(indice - 1)} className={`${VIEWER_BUTTON} absolute left-2 z-10 [@media(pointer:coarse)]:hidden`}>
            <ChevronLeft size={26} />
          </button>
        ) : null}
        <div className="absolute inset-y-0 bottom-2 left-14 right-14 [@media(pointer:coarse)]:inset-x-0">
          <TouchStage at={indice} total={fotos.length} onMove={onCambiar} onClose={onCerrar} onTap={() => setBare((before) => !before)} zooms={!isVideo} root={root} preview={(at) => <PhotoPreview foto={fotos[at]} />}>
            {isVideo ? (
              // Videos too (José, 21/10: the viewer drew them as a broken image); One UI controls since 15/12.
              <ViewerVideo key={foto.clientKey} videoRef={video} src={foto.media.url} poster={foto.media.thumbUrl} />
            ) : (
              <FullPhoto key={foto.clientKey} url={foto.media.url} thumb={foto.media.thumbUrl} alt={foto.body ?? 'Foto'} />
            )}
          </TouchStage>
        </div>
        {indice < fotos.length - 1 ? (
          <button type="button" aria-label="Foto siguiente" onClick={() => onCambiar(indice + 1)} className={`${VIEWER_BUTTON} absolute right-2 z-10 [@media(pointer:coarse)]:hidden`}>
            <ChevronRight size={26} />
          </button>
        ) : null}
      </div>
      <div data-testid="visor-pie" className={bars}>
        {foto.body ? <p className="px-6 pb-2 text-center text-sm text-white">{foto.body}</p> : null}
        {fotos.length > 1 ? <ThumbStrip fotos={fotos} indice={indice} onCambiar={onCambiar} /> : null}
        {props.footer}
        {props.action ? <ViewerAction action={props.action} /> : null}
      </div>
    </div>
  );
}


/** The mini player for a video (pending 14) and «Reenviar» (José 06/12), next to the download. */
function ViewerMediaActions(props: { foto: MensajeEnPantalla; video: RefObject<HTMLVideoElement>; onForward?: (foto: MensajeEnPantalla) => void; onCerrar: () => void; className: string }) {
  const { foto, video, onCerrar } = props;
  if (!foto.media?.url) return null;
  return (
    <>
      {foto.media.mime?.startsWith('video/') ? (
        // The mini player (pending 14): it keeps playing from here after the viewer closes.
        <button
          type="button"
          data-testid="visor-mini-reproductor"
          aria-label="Mini reproductor"
          title="Mini reproductor"
          onClick={() => {
            openMiniPlayer({ url: foto.media!.url!, poster: foto.media!.thumbUrl, startAt: video.current?.currentTime ?? 0, title: foto.body || 'Video' });
            onCerrar();
          }}
          className={props.className}
        >
          <PictureInPicture2 size={20} />
        </button>
      ) : null}
      {props.onForward ? (
        <button type="button" data-testid="visor-reenviar" aria-label="Reenviar" title="Reenviar" onClick={() => props.onForward?.(foto)} className={props.className}>
          <Forward size={20} />
        </button>
      ) : null}
    </>
  );
}

/** Prototype `.vthumbs`: 44 × 44, radius 12; the one in sight bright with a white ring, the rest at .55. */
function ThumbStrip(props: { fotos: MensajeEnPantalla[]; indice: number; onCambiar: (indice: number) => void }) {
  const current = useRef<HTMLButtonElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const thumb = current.current;
    const box = strip.current;
    if (!thumb || !box) return;
    box.scrollLeft = stripScrollFor({ thumbLeft: thumb.offsetLeft, thumbWidth: thumb.offsetWidth, stripWidth: box.clientWidth, contentWidth: box.scrollWidth });
  }, [props.indice]);
  return (
    <div ref={strip} data-testid="visor-tira" className="relative shrink-0 overflow-x-auto px-2.5 py-2.5 [scrollbar-width:none]">
      {/* Centred while it fits; once wider than the screen it scrolls from the first one (justify-center would cut the start). */}
      <div className="mx-auto flex w-max gap-1.5">
      {props.fotos.map((foto, index) => {
        const on = index === props.indice;
        return (
          <button
            key={foto.clientKey}
            ref={on ? current : undefined}
            type="button"
            data-testid={`visor-tira-${foto.seq}`}
            aria-label={`Ver ${index + 1} de ${props.fotos.length}`}
            aria-current={on}
            onClick={() => props.onCambiar(index)}
            className={`h-11 w-11 shrink-0 overflow-hidden rounded-[12px] bg-white/10 transition-opacity ${on ? 'opacity-100 ring-2 ring-white' : 'opacity-[0.55] hover:opacity-80'}`}
          >
            {foto.media?.thumbUrl || !foto.media?.mime?.startsWith('video/') ? <img src={foto.media?.thumbUrl ?? foto.media?.url} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
          </button>
        );
      })}
      </div>
    </div>
  );
}

/** The photo beside the one in sight, while the finger brings it in. */
function PhotoPreview({ foto }: { foto?: MensajeEnPantalla }) {
  const isVideo = Boolean(foto?.media?.mime?.startsWith('video/'));
  const src = foto?.media?.thumbUrl ?? (isVideo ? undefined : foto?.media?.url);
  return src ? <img src={src} alt="" className="h-full w-full object-contain" /> : null;
}

/**
 * The photo starts on the bubble's thumbnail (already in the cache) and the
 * full one fades in over it when it arrives (José, 21/10: it showed black for
 * a moment; WhatsApp is almost instant). Both `contain` on the same box, so
 * they cover each other exactly.
 */
function FullPhoto(props: { url: string; thumb?: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {props.thumb && !loaded ? <img src={props.thumb} alt="" aria-hidden className="absolute inset-0 h-full w-full object-contain" /> : null}
      <img data-testid="visor-foto" src={props.url} alt={props.alt} onLoad={() => setLoaded(true)} className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-150 ${loaded || !props.thumb ? 'opacity-100' : 'opacity-0'}`} />
    </>
  );
}
