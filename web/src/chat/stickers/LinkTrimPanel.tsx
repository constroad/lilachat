import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Loader2, Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react';
import {
  absoluteTenths, clipLengthChip, cropXAfterDrag, formatVideoLength, fullBarRatio, initialLinkTrim, nudgeTrim, pictureRect, squareOnScreen, stickerLinkFrameUrl, STICKER_LINK_NUDGE_MS, trimAtBarTap, zoomMarks, zoomWindowOf,
  type LinkTrim, type ScreenRect, type StickerLinkFrame, type StickerLinkJobView, type StickerLinkPreview,
} from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { cutStickerLinkClip } from './stickersApi';
import { VideoTrimStrip } from './VideoTrimStrip';

const MS_PER_SECOND = 1_000;
const PREVIEW_ASPECT = 16 / 9;
/** The dialog is about 560 px wide on a computer; the preview fills it. */
const PREVIEW_WIDTH = 528;

type Props = { jwt: string; job: StickerLinkJobView; preview: StickerLinkPreview; startHintMs: number | null; onClose: () => void; onClip: (clip: File) => void };

/** The trim, its 20 s of filmstrip (moved only when the trim leaves them) and the ±0,1 s nudges. */
function useLinkTrim(preview: StickerLinkPreview, startHintMs: number | null) {
  const first = useMemo(() => initialLinkTrim(preview, startHintMs), [preview, startHintMs]);
  const [trim, setTrim] = useState<LinkTrim>(first ?? { startMs: 0, endMs: preview.durationMs });
  const [zoom, setZoom] = useState(() => zoomWindowOf(trim, preview.durationMs));
  const set = (next: LinkTrim) => {
    setTrim(next);
    if (next.startMs < zoom.startMs || next.endMs > zoom.endMs) setZoom(zoomWindowOf(next, preview.durationMs));
  };
  // The strip works on the 20 s it shows: its times are moved to the preview's and back.
  const local = { startMs: trim.startMs - zoom.startMs, endMs: trim.endMs - zoom.startMs };
  const fromStrip = (next: LinkTrim) => set({ startMs: next.startMs + zoom.startMs, endMs: next.endMs + zoom.startMs });
  const nudge = (edge: 'start' | 'end', delta: number) => set(nudgeTrim(trim, edge, delta, preview.durationMs));
  return { ready: first !== null, trim, zoom, local, set, fromStrip, nudge };
}

/** The `<video>` plays only the trim; loop and sound are the person's. */
function usePreviewVideo(trim: LinkTrim) {
  const video = useRef<HTMLVideoElement>(null);
  const [loop, setLoop] = useState(true);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(true);
  const latest = useRef({ trim, loop });
  latest.current = { trim, loop };
  // React sets `muted` only when the element is born: later changes go to the element itself.
  useEffect(() => {
    if (video.current) video.current.muted = muted;
  }, [muted]);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.currentTime = trim.startMs / MS_PER_SECOND;
  }, [trim.startMs, trim.endMs]);
  const onTime = () => {
    const element = video.current;
    if (!element || element.currentTime * MS_PER_SECOND < latest.current.trim.endMs) return;
    element.currentTime = latest.current.trim.startMs / MS_PER_SECOND;
    if (latest.current.loop) return;
    element.pause();
    setPlaying(false);
  };
  const togglePlay = () => {
    const element = video.current;
    if (!element) return;
    if (playing) element.pause();
    else void element.play().catch(() => undefined);
    setPlaying(!playing);
  };
  return { video, loop, muted, playing, onTime, togglePlay, toggleLoop: () => setLoop((on) => !on), toggleSound: () => setMuted((off) => !off) };
}

/**
 * «Recortar» on the web (José 06/12, mobile design sl-07 in a dialog): the
 * preview with play, loop and sound; «Cuadrado» or «Completo»; the whole
 * video's bar; 20 s of filmstrip on the same trim strip as the clip editor;
 * INICIO and FIN with ±0,1 s; «4,5 s · máx. 6 s».
 */
export function LinkTrimPanel(props: Props) {
  const { preview } = props;
  const trimmer = useLinkTrim(preview, props.startHintMs);
  const player = usePreviewVideo(trimmer.trim);
  const [frame, setFrame] = useState<StickerLinkFrame>('square');
  const [cropX, setCropX] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(trimmer.ready ? '' : 'Ese video es muy corto para un sticker.');
  const next = async () => {
    if (busy || !trimmer.ready) return;
    setBusy(true);
    setNotice('');
    const cut = await cutStickerLinkClip(props.jwt, props.job.id, { ...trimmer.trim, frame, cropX });
    setBusy(false);
    if (!cut.ok) return setNotice(cut.message);
    props.onClip(cut.file);
  };
  const footer = (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={props.onClose} className="h-11 rounded-xl px-4 text-[14px] font-semibold text-on-surface-variant hover:bg-background">Cancelar</button>
      <button type="button" data-testid="siguiente-sticker-enlace" disabled={busy || !trimmer.ready} onClick={() => void next()} className="flex h-11 min-w-28 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-[14px] font-bold text-on-primary disabled:opacity-50">
        {busy ? <Loader2 size={16} className="animate-spin" /> : null} Siguiente
      </button>
    </div>
  );
  const marks = zoomMarks(trimmer.zoom, preview.offsetMs);
  return (
    <Overlay title="Recortar" onClose={busy ? () => undefined : props.onClose} header={<Heading title="Recortar" />} footer={footer}>
      <div data-testid="recortar-sticker-enlace" className="flex flex-col gap-4">
        <PreviewBox preview={preview} frame={frame} cropX={cropX} onCropX={setCropX} player={player} />
        <div role="group" aria-label="Encuadre" className="flex rounded-xl border border-outline/20 bg-surface p-1">
          {(['square', 'full'] as const).map((option) => (
            <button key={option} type="button" data-testid={`encuadre-${option === 'square' ? 'cuadrado' : 'completo'}`} aria-pressed={frame === option} onClick={() => setFrame(option)} className={`h-10 flex-1 rounded-lg text-[14px] font-semibold ${frame === option ? 'bg-primary/[0.14] text-primary' : 'text-on-surface-variant hover:bg-background'}`}>
              {option === 'square' ? 'Encuadre: Cuadrado' : 'Completo'}
            </button>
          ))}
        </div>
        <FullBar preview={preview} trim={trimmer.trim} onMove={trimmer.set} />
        <div>
          <div className="mb-1.5 flex justify-between px-1 text-[12px] font-bold tabular-nums text-on-surface-variant">{marks.map((mark, index) => <span key={index}>{mark}</span>)}</div>
          <VideoTrimStrip videoMs={trimmer.zoom.endMs - trimmer.zoom.startMs} trim={trimmer.local} disabled={busy} onChange={trimmer.fromStrip} offsetMs={preview.offsetMs + trimmer.zoom.startMs} frameAt={(ms) => stickerLinkFrameUrl(preview.framesUrl, ms + trimmer.zoom.startMs, preview.durationMs)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <EdgeCard id="inicio" label="Inicio" time={absoluteTenths(trimmer.trim.startMs, preview.offsetMs)} onNudge={(delta) => trimmer.nudge('start', delta)} />
          <EdgeCard id="fin" label="Fin" time={absoluteTenths(trimmer.trim.endMs, preview.offsetMs)} onNudge={(delta) => trimmer.nudge('end', delta)} />
        </div>
        <div className="flex flex-col items-center gap-2 text-center">
          <span data-testid="largo-sticker-enlace" className="rounded-full border border-outline/30 bg-surface px-3.5 py-1.5 text-[13px] font-bold tabular-nums text-on-surface">{clipLengthChip(trimmer.trim)}</span>
          <p className="text-[13px] text-on-surface-variant">Arrastra las asas o toca ±0,1 s para afinar.</p>
          {!preview.hasAudio ? <p className="text-[13px] text-on-surface-variant">Este video no tiene sonido: el sticker saldrá mudo.</p> : null}
          {notice ? <p role="alert" data-testid="aviso-sticker-enlace" className="w-full rounded-xl bg-error/10 px-3 py-2 text-[13px] text-error">{notice}</p> : null}
        </div>
      </div>
    </Overlay>
  );
}

type Player = ReturnType<typeof usePreviewVideo>;

function PreviewBox(props: { preview: StickerLinkPreview; frame: StickerLinkFrame; cropX: number; onCropX: (cropX: number) => void; player: Player }) {
  const box = { width: PREVIEW_WIDTH, height: PREVIEW_WIDTH / PREVIEW_ASPECT };
  const picture = pictureRect(box, props.preview);
  const square = squareOnScreen(picture, props.cropX);
  const { player } = props;
  return (
    <div data-testid="vista-sticker-enlace" className="relative mx-auto aspect-video w-full max-w-[528px] overflow-hidden rounded-xl bg-background">
      <video ref={player.video} src={props.preview.videoUrl} autoPlay muted={player.muted} playsInline onTimeUpdate={player.onTime} className="h-full w-full object-contain" />
      {props.frame === 'square' ? <SquareOverlay square={square} picture={picture} box={box} cropX={props.cropX} onCropX={props.onCropX} /> : null}
      <button type="button" data-testid="reproducir-sticker-enlace" aria-label={player.playing ? 'Pausar' : 'Reproducir'} onClick={player.togglePlay} className="absolute bottom-3 left-1/2 grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full bg-surface/90 text-on-surface shadow-sm">
        {player.playing ? <Pause size={22} /> : <Play size={22} />}
      </button>
      <div className="absolute bottom-3 right-3 flex gap-2">
        <button type="button" data-testid="bucle-sticker-enlace" aria-label={player.loop ? 'Quitar el bucle' : 'Repetir en bucle'} aria-pressed={player.loop} onClick={player.toggleLoop} className={`grid h-11 w-11 place-items-center rounded-full bg-surface/90 shadow-sm ${player.loop ? 'text-primary' : 'text-on-surface-variant'}`}>
          <Repeat size={18} />
        </button>
        <button type="button" data-testid="sonido-sticker-enlace" aria-label={player.muted ? 'Activar el sonido' : 'Silenciar'} onClick={player.toggleSound} className="grid h-11 w-11 place-items-center rounded-full bg-surface/90 text-on-surface shadow-sm">
          {player.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>
    </div>
  );
}

/** Half dark outside the square; the square drags sideways (in % of the box, so the dialog's width does not matter). */
function SquareOverlay(props: { square: ScreenRect; picture: ScreenRect; box: { width: number; height: number }; cropX: number; onCropX: (cropX: number) => void }) {
  const origin = useRef<{ x: number; cropX: number; scale: number } | null>(null);
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;
  const { square, box } = props;
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const shown = event.currentTarget.parentElement?.getBoundingClientRect().width ?? box.width;
    origin.current = { x: event.clientX, cropX: props.cropX, scale: box.width / shown };
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (origin.current) props.onCropX(cropXAfterDrag(origin.current.cropX, (event.clientX - origin.current.x) * origin.current.scale, props.picture));
  };
  return (
    <div className="pointer-events-none absolute inset-0">
      <div className="absolute inset-y-0 left-0 bg-black/50" style={{ width: pct(square.left, box.width) }} />
      <div className="absolute inset-y-0 right-0 bg-black/50" style={{ width: pct(box.width - square.left - square.width, box.width) }} />
      <div
        data-testid="cuadro-sticker-enlace"
        aria-label="Mover el encuadre"
        onPointerDown={grab}
        onPointerMove={drag}
        onPointerUp={() => (origin.current = null)}
        className="pointer-events-auto absolute cursor-grab touch-none border-2 border-white active:cursor-grabbing"
        style={{ left: pct(square.left, box.width), top: pct(square.top, box.height), width: pct(square.width, box.width), height: pct(square.height, box.height) }}
      />
    </div>
  );
}

function FullBar(props: { preview: StickerLinkPreview; trim: LinkTrim; onMove: (trim: LinkTrim) => void }) {
  const ratio = fullBarRatio(props.trim, props.preview);
  const press = (event: PointerEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0) props.onMove(trimAtBarTap((event.clientX - rect.left) / rect.width, props.trim, props.preview));
  };
  return (
    <div className="flex items-center gap-2.5 text-[12px] font-bold tabular-nums text-on-surface-variant">
      <span>0:00</span>
      <button type="button" data-testid="barra-video-entero" aria-label="Mover el tramo a otra parte del video" onPointerDown={press} className="relative h-8 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-background" />
        <span className="absolute top-1/2 h-2 w-2.5 -translate-y-1/2 rounded-full bg-primary" style={{ left: `calc(${ratio * 100}% - 5px)` }} />
      </button>
      <span>{formatVideoLength(props.preview.totalMs)}</span>
    </div>
  );
}

function EdgeCard({ id, label, time, onNudge }: { id: string; label: string; time: string; onNudge: (delta: number) => void }) {
  return (
    <div className="rounded-xl border border-outline/25 bg-surface p-3.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{label}</p>
      <p data-testid={`tiempo-${id}-sticker-enlace`} className="mb-3 mt-1 text-[22px] font-extrabold tabular-nums text-on-surface">{time}</p>
      <div className="flex gap-2">
        {[-STICKER_LINK_NUDGE_MS, STICKER_LINK_NUDGE_MS].map((delta) => (
          <button key={delta} type="button" data-testid={`${id}-${delta < 0 ? 'menos' : 'mas'}-sticker-enlace`} aria-label={`${label} ${delta < 0 ? 'menos' : 'más'} una décima`} onClick={() => onNudge(delta)} className="h-11 flex-1 rounded-lg bg-background text-[14px] font-bold tabular-nums text-on-surface hover:bg-primary/10">
            {delta < 0 ? '−0,1' : '+0,1'}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The dialog's title over its kicker, as the clip editor's. */
export function Heading({ title = 'Desde un enlace' }: { title?: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-widest text-primary">Sticker con sonido</p>
      <h2 className="text-base font-bold tracking-tight">{title}</h2>
    </div>
  );
}
