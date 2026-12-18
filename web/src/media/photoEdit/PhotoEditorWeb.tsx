import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Loader2, RotateCcw, Undo2, X } from 'lucide-react';
import { blankMarkup, fitContain, PEN_COLORS, PEN_SIZES, undoLastStroke, WHOLE_PHOTO, withCrop, type PhotoMarkup, type Rect } from '@lilachat/shared';
import { useBackCloses } from '../../pwa/useBackCloses';
import { CropShade, PenPicker, StrokesCanvas, ToolTabs } from './EditorParts';
import { renderEditedPhoto } from './paintMarkup';
import { useMarkupPointer, type EditorTool, type Pen } from './useMarkupPointer';

type Size = { width: number; height: number };
/** Room around the photo so its corners can be grabbed at the border (px). */
const STAGE_PADDING = 16;
const HEADER_BUTTON = 'grid h-10 w-10 place-items-center rounded-full text-white transition-transform hover:bg-white/10 active:scale-90 disabled:opacity-40';

/** The stage's size, again when the window changes (a phone turned, the keyboard). */
function useBoxSize(element: RefObject<HTMLElement>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const measure = () => element.current && setSize({ width: element.current.clientWidth, height: element.current.clientHeight });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [element]);
  return size;
}

function usePhotoUrl(file: File): string | undefined {
  // Made and revoked by the same effect: a second mount (StrictMode) gets an address of its own.
  const [url, setUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url;
}

/** Where the whole photo sits on the stage, `contain` with its padding. */
function shownRect(photo: Size | null, box: Size | null): Rect | null {
  if (!photo || !box || box.width <= STAGE_PADDING * 2 || box.height <= STAGE_PADDING * 2) return null;
  const fitted = fitContain(photo.width, photo.height, box.width - STAGE_PADDING * 2, box.height - STAGE_PADDING * 2);
  return { ...fitted, x: fitted.x + STAGE_PADDING, y: fitted.y + STAGE_PADDING };
}

/**
 * Edit a picked photo before sending it (José 17/12: «no puedo tocar el thumbnail para editarlo o recortar»):
 * draw lines in five colors and three widths with «Deshacer», and cut it. The photo that comes out is the
 * real one with its lines (`renderEditedPhoto`), and takes the place of the picked one in the same send queue.
 */
export default function PhotoEditorWeb(props: { file: File; onCancel: () => void; onDone: (file: File) => void }) {
  useBackCloses(true, props.onCancel);
  const url = usePhotoUrl(props.file);
  const stage = useRef<HTMLDivElement>(null);
  const box = useBoxSize(stage);
  const [photo, setPhoto] = useState<Size | null>(null);
  const shown = useMemo(() => shownRect(photo, box), [photo, box]);
  const [markup, setMarkup] = useState<PhotoMarkup>(blankMarkup);
  const [tool, setTool] = useState<EditorTool>('draw');
  const [pen, setPen] = useState<Pen>({ color: PEN_COLORS[0], width: PEN_SIZES[1].width });
  const [phase, setPhase] = useState<'editing' | 'saving' | 'failed'>('editing');
  const pointer = useMarkupPointer({ stage, shown, tool, pen, markup, setMarkup });
  const finish = async () => {
    setPhase('saving');
    try {
      props.onDone(await renderEditedPhoto(props.file, markup));
    } catch (error) {
      console.warn('[photo-editor] render failed', error);
      setPhase('failed');
    }
  };
  return (
    <div role="dialog" aria-label="Editar foto" data-testid="editor-foto" className="oneui-viewer-in fixed inset-0 z-50 flex flex-col overflow-clip bg-black text-white">
      <header className="flex items-center gap-1.5 px-2 pb-2 pt-[calc(12px+env(safe-area-inset-top))]">
        <button type="button" data-testid="editor-foto-cancelar" aria-label="Cancelar" title="Cancelar" onClick={props.onCancel} className={HEADER_BUTTON}><X size={22} /></button>
        <p className="min-w-0 flex-1 truncate text-[15px] font-bold">Editar foto</p>
        {tool === 'draw' ? (
          <button type="button" data-testid="editor-foto-deshacer" aria-label="Deshacer" title="Deshacer" disabled={!markup.strokes.length} onClick={() => setMarkup(undoLastStroke)} className={HEADER_BUTTON}><Undo2 size={20} /></button>
        ) : (
          <button type="button" data-testid="editor-foto-restablecer" aria-label="Restablecer el recorte" title="Restablecer el recorte" onClick={() => setMarkup((before) => withCrop(before, WHOLE_PHOTO))} className={HEADER_BUTTON}><RotateCcw size={20} /></button>
        )}
        <button type="button" data-testid="editor-foto-listo" disabled={!shown || phase === 'saving'} onClick={() => void finish()} className="flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-black transition-transform active:scale-95 disabled:opacity-50">
          {phase === 'saving' ? <Loader2 size={16} className="animate-spin" /> : null}
          Listo
        </button>
      </header>
      <div ref={stage} data-testid="editor-foto-escenario" className="relative min-h-0 flex-1 touch-none select-none overflow-clip" {...pointer.handlers}>
        <img data-testid="editor-foto-imagen" src={url} alt="Foto a editar" draggable={false} onLoad={(event) => setPhoto({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} className="pointer-events-none absolute object-fill" style={shown ? { left: shown.x, top: shown.y, width: shown.width, height: shown.height } : { opacity: 0 }} />
        {shown && box ? <StrokesCanvas box={box} shown={shown} strokes={markup.strokes} live={pointer.live} pen={pen} /> : null}
        {shown && (tool === 'crop' || markup.crop !== WHOLE_PHOTO) ? <CropShade crop={markup.crop} shown={shown} handles={tool === 'crop'} /> : null}
      </div>
      <footer className="flex flex-col gap-3 px-3 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
        {phase === 'failed' ? <p role="alert" className="text-center text-[13px] text-white">No se pudo editar esta foto. Prueba de nuevo.</p> : null}
        {tool === 'draw' ? <PenPicker pen={pen} onPen={setPen} /> : <p className="text-center text-[13px] text-white/75">Arrastra las esquinas para recortar.</p>}
        <ToolTabs tool={tool} onTool={setTool} />
      </footer>
    </div>
  );
}
