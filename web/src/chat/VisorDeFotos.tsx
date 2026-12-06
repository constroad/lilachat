import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronLeft, ChevronRight, Download, Forward, PictureInPicture2, Sticker, Trash2, X } from 'lucide-react';
import { formatClock, formatDayLabel } from '@lilachat/shared';
import type { MensajeEnPantalla } from './types';
import { openMiniPlayer } from '../media/miniPlayer';

function ViewerAction({ action }: { action: { label: string; onPress: () => void } }) {
  return (
    <button type="button" data-testid="visor-accion" onClick={action.onPress} className="mx-auto mb-6 flex h-12 items-center rounded-full bg-white px-6 text-[15px] font-semibold text-black hover:bg-white/90">
      {action.label}
    </button>
  );
}

/**
 * Las fotos del chat a pantalla completa (W2), como WhatsApp Web: flechas (y
 * las del teclado) para pasar a la anterior o la siguiente, Escape para salir y
 * un botón para bajarla. Antes la foto se abría en otra pestaña.
 */
export function PhotoViewer(props: { fotos: MensajeEnPantalla[]; indice: number; onCambiar: (indice: number) => void; onCerrar: () => void; /** Takes the photo on screen out, where the opener allows it. */ onRemove?: () => void; /** A GIF of the chat becomes my animated sticker (pending 37); absent in a secret chat. */ onMakeSticker?: (foto: MensajeEnPantalla) => void; /** «Reenviar» to another chat or channel (José 06/12); absent where the message menu would not offer it. */ onForward?: (foto: MensajeEnPantalla) => void; /** A form's option seen in the viewer: «Elegir esta lectura» (design h-03). */ action?: { label: string; onPress: () => void }; /** What the opener adds under the photo on screen: «Antes / Después» in a service's Drive. */ footer?: ReactNode }) {
  const { fotos, indice, onCambiar, onCerrar } = props;
  const foto = fotos[indice];
  const video = useRef<HTMLVideoElement>(null);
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
  const boton = 'grid h-11 w-11 place-items-center rounded-full text-white hover:bg-white/10';
  return (
    <div data-testid="visor-fotos" role="dialog" aria-label="Foto" className="fixed inset-0 z-40 flex flex-col bg-black">
      <header className="flex items-center gap-2 px-4 py-3 text-white">
        <p className="min-w-0 flex-1 truncate text-sm">{`${formatDayLabel(foto.at)}, ${formatClock(foto.at)}`}</p>
        {props.onRemove ? (
          <button type="button" data-testid="visor-eliminar" aria-label="Eliminar" onClick={props.onRemove} className={boton}>
            <Trash2 size={20} />
          </button>
        ) : null}
        {props.onMakeSticker && foto.media.mime === 'image/gif' ? (
          <button type="button" data-testid="visor-gif-a-sticker" onClick={() => props.onMakeSticker?.(foto)} className="flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white hover:bg-white/10">
            <Sticker size={18} />
            Convertir en sticker animado
          </button>
        ) : null}
        <ViewerMediaActions foto={foto} video={video} onForward={props.onForward} onCerrar={onCerrar} className={boton} />
        <a href={foto.media.url} download target="_blank" rel="noopener noreferrer" aria-label="Descargar" className={boton}>
          <Download size={20} />
        </a>
        <button type="button" aria-label="Cerrar" onClick={onCerrar} className={boton}>
          <X size={22} />
        </button>
      </header>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 pb-6">
        {indice > 0 ? (
          <button type="button" aria-label="Foto anterior" onClick={() => onCambiar(indice - 1)} className={`${boton} absolute left-2`}>
            <ChevronLeft size={26} />
          </button>
        ) : null}
        <div className="absolute inset-y-0 left-14 right-14 bottom-6">
          {foto.media.mime?.startsWith('video/') ? (
            // Videos too (José, 21/10: the viewer drew them as a broken image).
            <video ref={video} key={foto.clientKey} data-testid="visor-video" src={foto.media.url} poster={foto.media.thumbUrl} controls autoPlay className="h-full w-full object-contain" />
          ) : (
            <FullPhoto key={foto.clientKey} url={foto.media.url} thumb={foto.media.thumbUrl} alt={foto.body ?? 'Foto'} />
          )}
        </div>
        {indice < fotos.length - 1 ? (
          <button type="button" aria-label="Foto siguiente" onClick={() => onCambiar(indice + 1)} className={`${boton} absolute right-2`}>
            <ChevronRight size={26} />
          </button>
        ) : null}
      </div>
      {foto.body ? <p className="px-6 pb-6 text-center text-sm text-white">{foto.body}</p> : null}
      {props.footer}
      {props.action ? <ViewerAction action={props.action} /> : null}
    </div>
  );
}


/** The mini player for a video (pending 14) and «Reenviar» (José 06/12), next to the download. */
function ViewerMediaActions(props: { foto: MensajeEnPantalla; video: RefObject<HTMLVideoElement>; onForward?: (foto: MensajeEnPantalla) => void; onCerrar: () => void; className: string }) {
  const { foto, video, onCerrar } = props;
  const boton = props.className;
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
          className={boton}
        >
          <PictureInPicture2 size={20} />
        </button>
      ) : null}
      {props.onForward ? (
        <button type="button" data-testid="visor-reenviar" aria-label="Reenviar" title="Reenviar" onClick={() => props.onForward?.(foto)} className={boton}>
          <Forward size={20} />
        </button>
      ) : null}
    </>
  );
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
