import { useEffect, useRef, useState, type ReactNode } from 'react';
import { burstHint, doneLabel, recordingLabel } from '@lilachat/shared';
import { useWebCameraAsk, type WebCameraAsk } from './cameraRequests';
import { frameOf, useCameraStream, useLensControls, useWebLiveStamp, useWebRecorder, type CameraMode } from './useWebCamera';
import { usePinchZoom, useZoomSlider, ZoomPills } from './WebZoom';
import { BurstThumb, TakenSheet } from './BurstShots';
import { Chips, DoneButton, HintPill, ModeTabs, ReviewBar, ShutterRow, StampOverlay, TopBar } from './CameraControls';
import { shotNameOf, withStamp } from './shotStamp';
import { useBurst, type Burst } from './useBurst';
import { useCurrentSpaceLogo } from '../../spaces/currentSpace';
import { useBackCloses } from '../../pwa/useBackCloses';

const DENIED = 'Para tomar la foto, la cámara tiene que estar prendida. Permite la cámara en el navegador.';
const LOGO_KEY = 'lilachat.camara.logo';
type Taken = { blob: Blob; url: string; takenAt: string };
type Facing = 'environment' | 'user';

function readLogoPref(): boolean {
  try {
    return localStorage.getItem(LOGO_KEY) !== '0';
  } catch {
    return true;
  }
}

function saveLogoPref(on: boolean): void {
  try {
    localStorage.setItem(LOGO_KEY, on ? '1' : '0');
  } catch {
    // A private window keeps no preference: the chip still works for this shot.
  }
}

/** Mounted once beside the shell: it opens when someone asks for a shot. */
export function WebCameraHost() {
  const ask = useWebCameraAsk();
  return ask ? <WebCamera key={ask.id} ask={ask} onDone={ask.finish} /> : null;
}

/** The lens, its stamp and what a shot of it becomes: a file that carries the stamp for the server to burn. */
function useShooting(ask: WebCameraAsk, onShot: (blob: Blob, takenAt: string) => void) {
  const [mode, setMode] = useState<CameraMode>(ask.video?.first ? 'video' : 'picture');
  const [facing, setFacing] = useState<Facing>('environment');
  const [logo, setLogo] = useState(readLogoPref);
  const camera = useCameraStream(mode, facing);
  const live = useWebLiveStamp();
  const recorder = useWebRecorder(camera.stream, ask.video?.maxSeconds ?? 0);
  const shoot = async () => {
    if (recorder.recording) return recorder.stop();
    const takenAt = new Date().toISOString();
    const blob = await (mode === 'picture' ? frameOf(camera.video.current) : recorder.start());
    if (blob) onShot(blob, takenAt);
  };
  const fileOf = (blob: Blob, takenAt: string): File => withStamp(new File([blob], shotNameOf(blob.type, Date.now()), { type: blob.type.split(';')[0] }), { timemark: true, point: live.point, logo, takenAt });
  return {
    mode, setMode, facing, camera, live, recorder, shoot, fileOf, logo,
    flip: () => setFacing(facing === 'environment' ? 'user' : 'environment'),
    toggleLogo: () => (saveLogoPref(!logo), setLogo(!logo)),
  };
}

/**
 * The only camera of the web (José 17/12, as One UI): the picture fills the screen and every control is glass over
 * it. The stamp shows live (hour, date, weekday and address, never the person's name) and the server burns the same
 * one while it compresses. One photo is reviewed before it is used; with `burst` it stays open and each shot leaves at once.
 */
export function WebCamera({ ask, onDone }: { ask: WebCameraAsk; onDone: (file: File | null) => void }) {
  const [taken, setTaken] = useState<Taken | null>(null);
  const [looking, setLooking] = useState(false);
  const [blinks, setBlinks] = useState(0);
  const gallery = useRef<HTMLInputElement>(null);
  const burst = useBurst(ask.burst);
  const keep = (blob: Blob, takenAt: string) => {
    if (!ask.burst) return setTaken({ blob, url: URL.createObjectURL(blob), takenAt });
    if (blob.type.startsWith('image/')) setBlinks((count) => count + 1);
    burst.take(shooting.fileOf(blob, takenAt));
  };
  const shooting = useShooting(ask, keep);
  const { camera, recorder } = shooting;
  const lens = useLensControls(camera.stream);
  const zoomSlider = useZoomSlider();
  const pinch = usePinchZoom(lens, zoomSlider);
  useEffect(() => () => void (taken && URL.revokeObjectURL(taken.url)), [taken]);
  // The phone's Back undoes one thing at a time: the recording stops (and is kept), the review closes, then the camera.
  useBackCloses(taken || recorder.recording ? 2 : 1, () => (recorder.recording ? recorder.stop() : taken ? setTaken(null) : onDone(null)));
  const pick = (files: File[]) => (ask.burst ? files.forEach(burst.take) : files[0] && onDone(files[0]));
  return (
    <div data-testid="camara-web" role="dialog" aria-modal="true" aria-label={ask.title} className="fixed inset-0 z-[90] overflow-hidden bg-black text-white">
      <ShotOrLive camera={camera} taken={taken} facing={shooting.facing} pinch={pinch} />
      {blinks ? <i key={blinks} aria-hidden className="camera-blink pointer-events-none absolute inset-0 bg-white opacity-0" /> : null}
      {/* Over the picture and never over each other: upright one under the other, sideways the controls in a column on the right. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col gap-3 pb-[max(16px,env(safe-area-inset-bottom))] pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] pt-[max(12px,env(safe-area-inset-top))] landscape:flex-row">
        <OverPicture ask={ask} shooting={shooting} lens={lens} reviewing={taken !== null} />
        <div className="pointer-events-auto mx-auto flex w-full max-w-[460px] shrink-0 flex-col items-center justify-end gap-2.5 landscape:mx-0 landscape:w-[300px] landscape:gap-1.5">
          {taken
            ? <ReviewBar video={taken.blob.type.startsWith('video/')} onRetake={() => setTaken(null)} onUse={() => onDone(shooting.fileOf(taken.blob, taken.takenAt))} />
            : <LiveControls ask={ask} shooting={shooting} burst={burst} zoom={<ZoomPills lens={lens} slider={zoomSlider} />} onLook={() => setLooking(true)} onGallery={() => gallery.current?.click()} onClose={() => onDone(null)} />}
        </div>
      </div>
      {looking ? <TakenSheet burst={burst} onClose={() => setLooking(false)} /> : null}
      {/* As the APK: the gallery from inside the camera; a picked file carries no stamp (it was not shot now). */}
      {/* gates-allow: camara this IS the camera's own gallery button, not a second way to shoot */}
      <input ref={gallery} type="file" data-testid="galeria-camara" accept={ask.video ? 'image/*,video/*' : 'image/*'} multiple={Boolean(ask.burst)} hidden onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ''; pick(files); }} />
    </div>
  );
}
type Shooting = ReturnType<typeof useShooting>;

/** What is written over the picture: the title or the clock, the flash, the chips, the logo and the live stamp. */
function OverPicture({ ask, shooting, lens, reviewing }: { ask: WebCameraAsk; shooting: Shooting; lens: ReturnType<typeof useLensControls>; reviewing: boolean }) {
  const { camera, live, logo, recorder } = shooting;
  const clock = recorder.recording ? recordingLabel(recorder.elapsedMs, ask.video?.maxSeconds) : null;
  const chips = !reviewing && !recorder.recording && camera.state === 'live';
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-2">
      <div className="space-y-2">
        <TopBar title={ask.title} clock={clock} flash={lens.canTorch && !reviewing ? { on: lens.torch, toggle: lens.toggleTorch } : null} />
        <div className="flex items-start justify-between gap-2">{chips ? <Chips point={live.point} logo={logo} onLogo={shooting.toggleLogo} /> : <span />}<LogoPicture shown={logo && camera.state !== 'denied'} /></div>
      </div>
      {camera.state === 'denied' ? null : <StampOverlay stamp={live.stamp} />}
    </div>
  );
}

type LiveControlsProps = { ask: WebCameraAsk; shooting: Shooting; burst: Burst; zoom: ReactNode; onLook: () => void; onGallery: () => void; onClose: () => void };
/** From top to bottom: what there is to say, the zoom, the shutter, «Foto | Video» and the way out. */
function LiveControls({ ask, shooting, burst, zoom, onLook, onGallery, onClose }: LiveControlsProps) {
  const { state } = shooting.camera;
  const { recording } = shooting.recorder;
  const { shots, full, newest } = burst;
  return (
    <>
      <HintPill text={state === 'denied' ? DENIED : burstHint(shots, ask.burst?.max)} />
      {state === 'live' ? zoom : null}
      <ShutterRow mode={shooting.mode} recording={recording} resting={state !== 'live' || (full && !recording)} thumb={shots.length ? <BurstThumb shots={shots} flying={newest} onOpen={onLook} /> : null} onShoot={() => void shooting.shoot()} onFlip={shooting.flip} onGallery={ask.gallery === false ? undefined : onGallery} />
      {ask.video && !recording ? <ModeTabs mode={shooting.mode} onMode={shooting.setMode} /> : null}
      {recording ? null : <DoneButton label={doneLabel(shots)} taken={shots.length > 0} onClick={onClose} />}
    </>
  );
}

/** The space's logo, where the server burns it. */
function LogoPicture({ shown }: { shown: boolean }) {
  const logo = useCurrentSpaceLogo();
  return shown && logo ? <img data-testid="sello-logo" src={logo} alt="" className="h-16 w-16 rounded-xl object-cover [@media(max-height:700px)]:h-12 [@media(max-height:700px)]:w-12" /> : null;
}

/** Edge to edge, with a soft shade where the controls go. */
function ShotOrLive(props: { camera: ReturnType<typeof useCameraStream>; taken: Taken | null; facing: Facing; pinch: ReturnType<typeof usePinchZoom> }) {
  const mirror = props.facing === 'user' ? '-scale-x-100' : '';
  const filmed = props.taken?.blob.type.startsWith('video/');
  return (
    // touch-none: two fingers zoom the lens, not the page.
    <div className="absolute inset-0 touch-none" {...(props.taken ? {} : props.pinch)}>
      <video ref={props.camera.video} autoPlay playsInline muted className={`h-full w-full object-cover ${mirror} ${props.taken ? 'hidden' : ''}`} />
      {props.taken && filmed ? <video data-testid="revision-video" src={props.taken.url} autoPlay loop muted playsInline className="absolute inset-0 h-full w-full object-cover" /> : null}
      {props.taken && !filmed ? <img data-testid="revision-foto" src={props.taken.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[18%] bg-gradient-to-b from-black/45 to-transparent" />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 to-transparent" />
    </div>
  );
}
