import { useAskToClose } from '../../ui/useAskToClose';
import { useEffect, useMemo, useReducer, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { CircleDashed, Eraser, ImageUp, Loader2, Paintbrush, Pencil, SendHorizontal, Smile, Sparkles, Type, Undo2, X } from 'lucide-react';
import { BRUSH_SIZES, editSticker, initialEditorState, maskStroke, paletaDe, photoFrame, STICKER_COMPOSITION, STICKER_TEXT_SIZES, stickerGeometry, TEXT_COLORS, type BrushSize, type CutoutView, type Layer, type LibrarySticker, type MaskMode, type Point } from '@lilachat/shared';
import type { ApiResult } from '../../api';
import { drawSticker, exportSticker, layerBox, toLayerFrame } from './composeWeb';
import { photoToCanvas, refineWeb, removeBackground } from './cutoutWeb';
import { useBackCloses } from '../../pwa/useBackCloses';

type Phase = 'picking' | 'cutting' | 'editing' | 'saving';
type Size = keyof typeof STICKER_TEXT_SIZES;
type Drag = { mode: 'move' | 'rotate' | 'scale'; layer: Layer; start: Point } | { mode: 'pen' | 'brush'; points: Point[] };
/** How the brush stroke looks while drawing, before the cutout is redone (like the app). */
const BRUSH_TRAIL: Record<MaskMode, string> = { erase: 'rgba(239,68,68,0.55)', restore: 'rgba(34,197,94,0.55)' };
const EMOJIS = ['😂', '😍', '🔥', '👍', '🎉', '❤️', '😎', '🙏', '💯', '👏', '🚀', '✅'];
const CENTER: Point = { x: 0.5, y: 0.5 };
const SIDE = STICKER_COMPOSITION.side;
const BOX_PADDING = 10;
const ROTATE_GAP = 30;
const HANDLE_RADIUS = 9;
const HIT_RADIUS = 18;
const PEN_WIDTH = 0.022;
const NO_CUTOUT = 'No se pudo quitar el fondo: borra a mano lo que no quieras, o va la foto entera.';
/** The canvas cannot read the Tailwind tokens: the brand color comes from the shared palette. */
const SELECTION_COLOR = paletaDe('light').primary;

type Props = {
  chatName: string;
  onClose: () => void;
  onSave: (file: Blob) => Promise<ApiResult<{ sticker: LibrarySticker }>>;
  onSend: (sticker: LibrarySticker) => Promise<boolean>;
  onRemove: (sticker: LibrarySticker) => Promise<void>;
  /** The photo already chosen under «Crear» (design sc-01a): no second picker. */
  initialPhoto?: File;
};

/** Where the handles of a layer are, on the 512 canvas. */
function handlesOf(context: CanvasRenderingContext2D, layer: Layer) {
  const box = layerBox(context, layer);
  const place = (x: number, y: number) => ({ x: box.cx + x * Math.cos(layer.rotation) - y * Math.sin(layer.rotation), y: box.cy + x * Math.sin(layer.rotation) + y * Math.cos(layer.rotation) });
  const width = box.halfWidth + BOX_PADDING;
  const height = box.halfHeight + BOX_PADDING;
  return { box, width, height, rotate: place(0, -height - ROTATE_GAP), scale: place(width, height) };
}

/** The dashed selection box with its rotation and scale handles (design: like the app). */
function drawSelection(context: CanvasRenderingContext2D, layer: Layer) {
  const { box, width, height, rotate, scale } = handlesOf(context, layer);
  context.save();
  context.translate(box.cx, box.cy);
  context.rotate(layer.rotation);
  context.setLineDash([8, 6]);
  context.lineWidth = 3;
  context.strokeStyle = SELECTION_COLOR;
  context.strokeRect(-width, -height, width * 2, height * 2);
  context.restore();
  for (const handle of [rotate, scale]) {
    context.beginPath();
    context.arc(handle.x, handle.y, HANDLE_RADIUS, 0, 2 * Math.PI);
    context.fillStyle = 'white';
    context.fill();
    context.lineWidth = 3;
    context.setLineDash([]);
    context.strokeStyle = SELECTION_COLOR;
    context.stroke();
  }
}

/**
 * «Crear sticker» on the web (José, 20/10: «I upload a photo, WhatsApp removes
 * the background, I add text and make the sticker»; design `s1-web-stickers`).
 * The photo is cut in the browser (MediaPipe); text and emojis move, scale and
 * rotate with their handles; the pencil draws; the result is the same 512×512
 * the app builds.
 */
export function CreateStickerWeb(props: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const [phase, setPhase] = useState<Phase>('picking');
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const { askToClose, dialog } = useAskToClose({ changed: photo !== null, saving: false }, props.onClose);
  useBackCloses(true, askToClose);
  /** The cutout as a mask over the photo (alpha per pixel); erase/restore strokes go on top. */
  const [mask, setMask] = useState<Uint8ClampedArray | null>(null);
  const [brush, setBrush] = useState<{ mode: MaskMode; size: BrushSize } | null>(null);
  const [notice, setNotice] = useState('');
  const [penOn, setPenOn] = useState(false);
  const [penColor, setPenColor] = useState<string>(TEXT_COLORS[0]);
  const [livePen, setLivePen] = useState<Point[]>([]);
  const [keepInMine, setKeepInMine] = useState(true);
  const [emojisOpen, setEmojisOpen] = useState(false);
  const textInput = useRef<HTMLInputElement>(null);
  const [state, dispatch] = useReducer(editSticker, undefined, initialEditorState);
  // The image as it looks now: the mask (if on) and every brush stroke, cropped (`refineWeb`, like the app's `CutoutMask`).
  const shown = useMemo(() => (photo ? refineWeb(photo, state.cutout ? mask : null, state.maskStrokes) : null), [photo, mask, state.cutout, state.maskStrokes]);
  const image = shown?.canvas ?? null;
  const view: CutoutView | null = shown ? { box: shown.box, geometry: stickerGeometry({ width: shown.canvas.width, height: shown.canvas.height, outline: state.outline }), side: SIDE } : null;
  const textLayer = state.layers.find((layer) => layer.kind === 'text');
  const selected = state.layers.find((layer) => layer.id === state.selection);

  // The photo chosen under «Crear» goes straight to the cutout; without one, the gallery opens by itself.
  // Once: StrictMode runs the effect twice and the cutout is heavy.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (props.initialPhoto) void pickPhoto(props.initialPhoto);
    else fileRef.current?.click();
  }, []);
  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !image) return;
    const trail = brush ? { color: BRUSH_TRAIL[brush.mode], width: BRUSH_SIZES[brush.size] * 2 } : { color: penColor, width: PEN_WIDTH };
    const live = livePen.length > 1 ? [{ kind: 'stroke' as const, text: '', x: 0, y: 0, scale: 1, rotation: 0, points: livePen, ...trail }] : [];
    const backdrop = brush?.mode === 'restore' && photo && view ? { image: photo, frame: photoFrame(photo, view) } : undefined;
    drawSticker(canvas, image, state.outline, [...state.layers, ...live], backdrop);
    if (selected && selected.kind !== 'stroke') drawSelection(context, selected);
  }, [image, state.outline, state.layers, selected, livePen, penColor, brush, photo, view]);

  const cut = async (source: HTMLCanvasElement, point: Point) => {
    setPhase('cutting');
    try {
      const subject = await removeBackground(source, point);
      setMask(subject);
      setNotice(subject ? '' : 'No encontré a nadie ni nada para recortar: haz clic sobre lo que quieres.');
      if (subject && !state.cutout) dispatch({ type: 'toggle-cutout' });
    } catch (error) {
      console.error('[stickers] cutout', error);
      setNotice(NO_CUTOUT);
    }
    setPhase('editing');
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return photo ? undefined : props.onClose();
    try {
      const fresh = await photoToCanvas(file);
      setPhoto(fresh);
      setMask(null);
      await cut(fresh, CENTER);
    } catch {
      setNotice('No se pudo abrir esa imagen.');
      setPhase(photo ? 'editing' : 'picking');
    }
  };

  const write = (text: string) => (textLayer ? dispatch({ type: 'set-text', id: textLayer.id, text }) : dispatch({ type: 'add-text', text }));

  const finish = async () => {
    if (!image || phase !== 'editing') return;
    setPhase('saving');
    const clean = document.createElement('canvas');
    drawSticker(clean, image, state.outline, state.layers);
    const file = await exportSticker(clean);
    const saved = file ? await props.onSave(file) : null;
    if (!saved?.ok) {
      setNotice(saved?.message ?? 'No se pudo armar el sticker.');
      return setPhase('editing');
    }
    if (!(await props.onSend(saved.data.sticker))) {
      setNotice('Se guardó en Mis stickers, pero no se pudo mandar.');
      return setPhase('editing');
    }
    if (!keepInMine) await props.onRemove(saved.data.sticker);
    props.onClose();
  };

  const pointOf = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * SIDE, y: ((event.clientY - rect.top) / rect.height) * SIDE };
  };

  const layerAt = (context: CanvasRenderingContext2D, point: Point) =>
    [...state.layers].reverse().find((layer) => {
      if (layer.kind === 'stroke') return false;
      const box = layerBox(context, layer);
      const local = toLayerFrame(point, box, layer.rotation);
      return Math.abs(local.x) <= box.halfWidth + BOX_PADDING && Math.abs(local.y) <= box.halfHeight + BOX_PADDING;
    });

  const press = (event: PointerEvent<HTMLCanvasElement>) => {
    const context = event.currentTarget.getContext('2d');
    if (!context || phase !== 'editing') return;
    const point = pointOf(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (penOn || brush) {
      drag.current = { mode: brush ? 'brush' : 'pen', points: [{ x: point.x / SIDE, y: point.y / SIDE }] };
      return;
    }
    if (selected && selected.kind !== 'stroke') {
      const handles = handlesOf(context, selected);
      const near = (handle: Point) => Math.hypot(handle.x - point.x, handle.y - point.y) <= HIT_RADIUS;
      const mode = near(handles.rotate) ? 'rotate' : near(handles.scale) ? 'scale' : null;
      if (mode) {
        dispatch({ type: 'checkpoint' });
        drag.current = { mode, layer: selected, start: point };
        return;
      }
    }
    const hit = layerAt(context, point);
    if (hit) {
      dispatch({ type: 'select', id: hit.id });
      dispatch({ type: 'checkpoint' });
      drag.current = { mode: 'move', layer: hit, start: point };
      return;
    }
    dispatch({ type: 'select', id: null });
    // Without the cutout on, a click on the photo cuts THAT (in case the center was not the subject).
    if (photo && !(state.cutout && mask)) {
      const target = stickerGeometry({ width: photo.width, height: photo.height, outline: state.outline });
      const inPhoto = { x: (point.x - target.x) / target.width, y: (point.y - target.y) / target.height };
      if (inPhoto.x >= 0 && inPhoto.x <= 1 && inPhoto.y >= 0 && inPhoto.y <= 1) void cut(photo, inPhoto);
    }
  };

  const moveTo = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = drag.current;
    if (!current) return;
    const point = pointOf(event);
    if ('points' in current) {
      current.points.push({ x: point.x / SIDE, y: point.y / SIDE });
      return setLivePen([...current.points]);
    }
    const { layer, start } = current;
    const center = { x: layer.x * SIDE, y: layer.y * SIDE };
    if (current.mode === 'move') return dispatch({ type: 'move', id: layer.id, x: layer.x + (point.x - start.x) / SIDE, y: layer.y + (point.y - start.y) / SIDE, transient: true });
    const rotation = current.mode === 'rotate' ? layer.rotation + Math.atan2(point.y - center.y, point.x - center.x) - Math.atan2(start.y - center.y, start.x - center.x) : layer.rotation;
    const scale = current.mode === 'scale' ? layer.scale * (Math.hypot(point.x - center.x, point.y - center.y) / Math.max(1, Math.hypot(start.x - center.x, start.y - center.y))) : layer.scale;
    dispatch({ type: 'transform', id: layer.id, x: layer.x, y: layer.y, scale, rotation, transient: true });
  };

  const release = () => {
    const current = drag.current;
    drag.current = null;
    if (current?.mode === 'brush' && brush && view) {
      const stroke = maskStroke(brush.mode, BRUSH_SIZES[brush.size], current.points, view);
      if (stroke) dispatch({ type: 'add-mask-stroke', stroke });
    }
    if (current?.mode === 'pen') dispatch({ type: 'add-stroke', points: current.points, color: penColor, width: PEN_WIDTH });
    setLivePen([]);
  };
  const pickBrush = (mode: MaskMode) => {
    dispatch({ type: 'select', id: null });
    setPenOn(false);
    setBrush((before) => (before?.mode === mode ? null : { mode, size: before?.size ?? 'M' }));
  };

  const pickColor = (color: string) => {
    if (penOn) return setPenColor(color);
    if (!textLayer) return;
    dispatch({ type: 'select', id: textLayer.id });
    dispatch({ type: 'set-color', color });
  };
  const currentSize = (Object.keys(STICKER_TEXT_SIZES) as Size[]).find((key) => STICKER_TEXT_SIZES[key] === textLayer?.scale);
  const activeColor = penOn ? penColor : textLayer?.color;
  return (
    <div className="oneui-stk-scrim fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={askToClose}>
      {dialog}
      {/* One UI (José 15/12, prototype `editor()`): the black editor that comes up 40 px. */}
      <div data-testid="crear-sticker" role="dialog" aria-label="Crear sticker" onClick={(event) => event.stopPropagation()} className="oneui-stk-editor flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[30px] bg-black text-white shadow-2xl sm:max-w-lg sm:rounded-[30px]">
        <header className="flex items-center gap-1.5 px-2 pb-2.5 pt-3">
          <button type="button" data-testid="btn-cerrar-sticker" aria-label="Cerrar" onClick={askToClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full transition-transform hover:bg-white/10 active:scale-90"><X size={22} /></button>
          <span className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-bold">Crear sticker</h2>
            <span className="block truncate text-[12px] text-white/75">Foto · arrastra para mover, usa las manijas para girar y escalar</span>
          </span>
        </header>
        <input ref={fileRef} data-testid="input-foto-sticker" type="file" accept="image/*" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void pickPhoto(file); }} />

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2">
          {/* The canvas: a dark checkerboard, radius 22, a dashed outline 6 outside (prototype `.chk`). */}
          <div className="relative mx-auto mt-2 grid aspect-square w-full max-w-[280px] place-items-center overflow-hidden rounded-[22px] bg-[conic-gradient(rgb(255_255_255/0.16)_25%,rgb(255_255_255/0.1)_0_50%,rgb(255_255_255/0.16)_0_75%,rgb(255_255_255/0.1)_0)] bg-[length:24px_24px] outline-dashed outline-2 outline-offset-[6px] outline-white/25">
            {image ? (
              <canvas ref={canvasRef} data-testid="lienzo-sticker" onPointerDown={press} onPointerMove={moveTo} onPointerUp={release} onPointerCancel={release} className={`h-full w-full touch-none ${penOn || brush ? 'cursor-crosshair' : 'cursor-move'}`} />
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 text-sm text-white/75"><ImageUp size={28} /> Elige una foto</button>
            )}
            {phase === 'cutting' ? (
              <span data-testid="pastilla-quitando-fondo" className="absolute bottom-3.5 flex flex-col items-center rounded-[20px] bg-white/15 px-3.5 py-2 text-[13px] font-bold backdrop-blur-md">
                <span className="flex items-center gap-1.5"><Loader2 size={16} className="animate-spin" /> Quitando el fondo…</span>
                <span className="block text-[11px] font-normal text-white/75">La primera vez tarda unos segundos.</span>
              </span>
            ) : null}
            {mask && state.cutout && !brush ? <span data-testid="pastilla-fondo-eliminado" className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[12px] font-semibold"><span className="h-2 w-2 rounded-full bg-en-linea" /> Fondo eliminado</span> : null}
            {image ? <button type="button" data-testid="btn-cambiar-foto" onClick={() => fileRef.current?.click()} className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[12px] font-semibold hover:bg-black/80"><ImageUp size={13} /> Cambiar</button> : null}
          </div>
          {notice ? <p role="status" data-testid="aviso-sticker" className="mt-3 text-center text-[12px] text-white/75">{notice}</p> : null}
          {photo && !(mask && state.cutout) && phase === 'editing' && !penOn && !brush ? <p className="mt-3 text-center text-[12px] text-white/75">Haz clic sobre lo que quieras recortar.</p> : null}
          {brush ? <p data-testid="ayuda-pincel" className="mt-3 text-center text-[12px] text-white/75">{brush.mode === 'erase' ? 'Pasa el mouse con el botón apretado por lo que quieras quitar.' : 'Pasa el mouse con el botón apretado por lo que quieras recuperar de la foto.'}</p> : null}

          {/* The tools: icon over an 11 label (prototype `.tools`). */}
          <div className="mt-3 flex justify-around">
            <ToolButton testId="btn-texto-sticker" label="Agregar texto" onClick={() => { setPenOn(false); textInput.current?.focus(); }}><Type size={22} /></ToolButton>
            <ToolButton testId="btn-emoji-sticker" label="Agregar emoji" pressed={emojisOpen} onClick={() => setEmojisOpen((before) => !before)}><Smile size={22} /></ToolButton>
            <ToolButton testId="btn-lapiz-sticker" label="Dibujar" pressed={penOn} onClick={() => { dispatch({ type: 'select', id: null }); setBrush(null); setPenOn((before) => !before); }}><Pencil size={22} /></ToolButton>
            <ToolButton testId="btn-deshacer-sticker" label="Deshacer" onClick={() => dispatch({ type: 'undo' })}><Undo2 size={22} /></ToolButton>
          </div>
          {emojisOpen ? (
            <div className="mt-1 flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
              {EMOJIS.map((emoji) => <button key={emoji} type="button" data-testid={`emoji-sticker-${emoji}`} aria-label={`Agregar ${emoji}`} onClick={() => { setPenOn(false); dispatch({ type: 'add-emoji', emoji }); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] text-xl hover:bg-white/10">{emoji}</button>)}
            </div>
          ) : null}

          {/* The second row: pills (prototype `.tools.sub`). */}
          <div role="group" aria-label="Retocar el recorte" className="mt-2 flex flex-wrap items-center justify-center gap-1.5 opacity-90">
            <Pill testId="interruptor-recorte" role="switch" on={Boolean(mask) && state.cutout} onClick={() => (mask ? dispatch({ type: 'toggle-cutout' }) : photo && void cut(photo, CENTER))}><Sparkles size={18} /> Fondo automático</Pill>
            <Pill testId="btn-borrar-sticker" on={brush?.mode === 'erase'} disabled={!image} onClick={() => pickBrush('erase')}><Eraser size={18} /> Borrar</Pill>
            <Pill testId="btn-restaurar-sticker" on={brush?.mode === 'restore'} disabled={!image} onClick={() => pickBrush('restore')}><Paintbrush size={18} /> Restaurar</Pill>
            <Pill testId="interruptor-borde" role="switch" on={state.outline} onClick={() => dispatch({ type: 'toggle-outline' })}><CircleDashed size={18} /> Borde blanco</Pill>
          </div>
          {brush ? (
            <div role="group" aria-label="Tamaño del pincel" className="mt-2 flex items-center justify-center gap-1">
              {(Object.keys(BRUSH_SIZES) as BrushSize[]).map((size) => (
                <button key={size} type="button" data-testid={`pincel-${size}`} aria-label={`Pincel ${size}`} aria-pressed={brush.size === size} onClick={() => setBrush((before) => (before ? { ...before, size } : before))} className={`grid h-9 w-9 place-items-center rounded-full ${brush.size === size ? 'ring-2 ring-primary' : 'hover:bg-white/10'}`}>
                  <span className="rounded-full bg-white" style={{ width: { S: 6, M: 10, L: 16 }[size], height: { S: 6, M: 10, L: 16 }[size] }} />
                </button>
              ))}
            </div>
          ) : null}

          <section className="mt-3 rounded-[22px] bg-white/10 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor="sticker-text" className="text-[12px] font-extrabold uppercase tracking-wider text-white/70">Texto del sticker</label>
              <div role="group" aria-label="Tamaño" className="flex items-center gap-0.5 text-[12px]">
                {(Object.keys(STICKER_TEXT_SIZES) as Size[]).map((key) => (
                  <button key={key} type="button" data-testid={`tamano-${key}`} aria-pressed={currentSize === key} disabled={!textLayer} onClick={() => textLayer && dispatch({ type: 'set-scale', id: textLayer.id, scale: STICKER_TEXT_SIZES[key] })} className={`h-7 w-7 rounded-full font-bold disabled:opacity-40 ${currentSize === key ? 'bg-white text-black' : 'text-white/75 hover:bg-white/10'}`}>{key}</button>
                ))}
              </div>
            </div>
            <input ref={textInput} id="sticker-text" data-testid="input-texto-sticker" value={textLayer?.text ?? ''} maxLength={40} placeholder="¡Listo!" onFocus={() => textLayer && dispatch({ type: 'select', id: textLayer.id })} onChange={(event) => write(event.target.value)} className="h-11 w-full rounded-full bg-white/10 px-4 text-sm text-white outline-none placeholder:text-white/50 focus:ring-2 focus:ring-primary" />
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[13px] text-white/75">Color:</span>
              <div className="flex gap-1.5">
                {TEXT_COLORS.map((color) => (
                  <button key={color} type="button" data-testid={`color-${color}`} aria-label={`Color ${color}`} aria-pressed={activeColor === color} disabled={!textLayer && !penOn} onClick={() => pickColor(color)} className={`h-7 w-7 rounded-full border border-white/35 disabled:opacity-40 ${activeColor === color ? 'ring-2 ring-primary ring-offset-2 ring-offset-black' : ''}`} style={{ backgroundColor: color }} />
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Where it goes, «Guardar en Mis stickers» in white and the round send (prototype `.edf`). */}
        <footer className="px-4 pb-5 pt-3">
          <span className="block truncate text-[12px] text-white/75">Para: <b className="text-white">{props.chatName}</b> · Sticker personal</span>
          <div className="mt-2.5 flex items-center gap-2">
            <label className={`flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full text-[14px] font-bold transition-colors ${keepInMine ? 'bg-white text-black' : 'border border-white/30 text-white'}`}>
              <input type="checkbox" data-testid="check-guardar-sticker" checked={keepInMine} onChange={(event) => setKeepInMine(event.target.checked)} className="h-4 w-4 accent-primary" />
              Guardar en Mis stickers
            </label>
            <button type="button" data-testid="btn-mandar-sticker" aria-label="Enviar sticker" title="Enviar sticker" disabled={!image || phase !== 'editing'} onClick={() => void finish()} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary transition-transform active:scale-90 disabled:opacity-50">
              {phase === 'saving' ? <Loader2 size={20} className="animate-spin" /> : <SendHorizontal size={20} />}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

/** One tool of the bar (prototype `.tools`): its icon over an 11 label. */
function ToolButton(props: { testId: string; label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} aria-pressed={props.pressed} onClick={props.onClick} className={`flex min-w-[58px] flex-col items-center gap-1 rounded-2xl px-1.5 py-1.5 text-[11px] font-bold transition-transform hover:bg-white/10 active:scale-90 ${props.pressed ? 'bg-white/15' : ''}`}>
      {props.children}
      <span>{props.label}</span>
    </button>
  );
}

/** A pill of the second row (prototype `.tools.sub`): on, it takes the accent. */
function Pill(props: { testId: string; on: boolean; role?: 'switch'; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={props.testId} role={props.role} aria-checked={props.role ? props.on : undefined} aria-pressed={props.role ? undefined : props.on} disabled={props.disabled} onClick={props.onClick} className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold transition-colors disabled:opacity-40 ${props.on ? 'bg-primary text-on-primary' : 'bg-white/10 text-white hover:bg-white/15'}`}>
      {props.children}
    </button>
  );
}
