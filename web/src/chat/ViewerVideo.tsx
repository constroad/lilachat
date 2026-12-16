import { useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { Maximize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { nextPlaybackRate, playbackRateLabel, progressFraction, videoTimeLabel } from './viewerChrome';

/** Prototype `.vb` on black: a round 40 button. */
export const VIEWER_BUTTON = 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-white transition-transform hover:bg-white/10 active:scale-90';

/**
 * The video in the One UI viewer (José 15/12, prototype `.vplay` `.vctl`): a
 * glass play button in the middle, and at the foot the 4 px bar with its
 * 14 px knob, the time, mute, the «1×» speed and full screen. Only what the
 * browser's player already does; the numbers come from `viewerChrome.ts`.
 */
export function ViewerVideo(props: { videoRef: RefObject<HTMLVideoElement>; src: string; poster?: string }) {
  const { videoRef } = props;
  const box = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) void video.play()?.catch(() => undefined);
    else video.pause();
  };
  const seekTo = (fraction: number) => {
    const video = videoRef.current;
    if (video && duration > 0) video.currentTime = fraction * duration;
  };
  return (
    <div ref={box} className="relative h-full w-full bg-black">
      <video
        ref={videoRef}
        data-testid="visor-video"
        src={props.src}
        poster={props.poster}
        autoPlay
        playsInline
        onClick={toggle}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration)}
        onVolumeChange={(event) => setMuted(event.currentTarget.muted)}
        onRateChange={(event) => setRate(event.currentTarget.playbackRate)}
        className="h-full w-full cursor-pointer object-contain"
      />
      {playing ? null : (
        <button type="button" data-testid="visor-video-play" aria-label="Reproducir" onClick={toggle} className="absolute left-1/2 top-1/2 grid h-[72px] w-[72px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-white backdrop-blur-md transition-transform active:scale-90">
          <Play size={36} fill="currentColor" />
        </button>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-4 pb-4 pt-6 text-white">
        <SeekBar fraction={progressFraction(time, duration)} onSeek={seekTo} />
        <div className="flex items-center gap-2.5">
          <button type="button" data-testid="visor-video-pausa" aria-label={playing ? 'Pausar' : 'Reproducir'} onClick={toggle} className={VIEWER_BUTTON}>
            {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
          <span data-testid="visor-video-tiempo" className="text-[12px] tabular-nums">{videoTimeLabel(time)}</span>
          <span className="flex-1" />
          <ControlButton testId="visor-video-silenciar" label={muted ? 'Activar el sonido' : 'Silenciar'} onClick={() => videoRef.current && (videoRef.current.muted = !muted)}>
            {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          </ControlButton>
          <button type="button" data-testid="visor-video-velocidad" aria-label={`Velocidad ${playbackRateLabel(rate)}`} onClick={() => videoRef.current && (videoRef.current.playbackRate = nextPlaybackRate(rate))} className="h-10 rounded-full px-2.5 text-[13px] font-extrabold transition-transform hover:bg-white/10 active:scale-90">
            {playbackRateLabel(rate)}
          </button>
          <ControlButton testId="visor-video-pantalla-completa" label="Pantalla completa" onClick={() => void box.current?.requestFullscreen?.().catch(() => undefined)}>
            <Maximize size={19} />
          </ControlButton>
          <span data-testid="visor-video-duracion" className="text-[12px] tabular-nums">{videoTimeLabel(duration)}</span>
        </div>
      </div>
    </div>
  );
}

function ControlButton(props: { testId: string; label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" data-testid={props.testId} aria-label={props.label} title={props.label} onClick={props.onClick} className={VIEWER_BUTTON}>
      {props.children}
    </button>
  );
}

/** 4 px track, 14 px knob; press or drag along it to seek. */
function SeekBar(props: { fraction: number; onSeek: (fraction: number) => void }) {
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? props.fraction;
  const fractionOf = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return progressFraction(event.clientX - box.left, box.width);
  };
  return (
    <div
      data-testid="visor-video-barra"
      role="slider"
      aria-label="Avance del video"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(shown * 100)}
      className="cursor-pointer touch-none py-2.5"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDragging(fractionOf(event));
      }}
      onPointerMove={(event) => dragging !== null && setDragging(fractionOf(event))}
      onPointerUp={(event) => {
        setDragging(null);
        props.onSeek(fractionOf(event));
      }}
      onPointerCancel={() => setDragging(null)}
    >
      <div className="relative h-1 rounded-sm bg-white/25">
        <span className="absolute inset-y-0 left-0 rounded-sm bg-white" style={{ width: `${shown * 100}%` }} />
        <span className="absolute -top-[5px] -ml-[7px] h-3.5 w-3.5 rounded-full bg-white" style={{ left: `${shown * 100}%` }} />
      </div>
    </div>
  );
}
