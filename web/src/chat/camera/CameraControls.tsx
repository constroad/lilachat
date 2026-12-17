import type { ReactNode } from 'react';
import { Check, Image as GalleryIcon, RefreshCw, RotateCcw, Zap, ZapOff } from 'lucide-react';
import { precisionLabel, type GeoPoint, type Timemark } from '@lilachat/shared';
import { GLASS, OVER_PICTURE } from './glass';
import type { CameraMode } from './useWebCamera';

const ROUND = `grid h-12 w-12 shrink-0 place-items-center rounded-full ${GLASS}`;
export const WIDE = 'flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-[28px] px-4 text-[17px] font-bold';

/** What is asked, or the clock while it records, and the flash. The ways out are below and the phone's Back. */
export function TopBar(props: { title: string; clock: string | null; flash: { on: boolean; toggle: () => void } | null }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-2.5">
      {props.clock ? (
        <span className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[15px] font-bold tabular-nums ${GLASS}`}><span className="h-2.5 w-2.5 rounded-full bg-red-600" />{props.clock}</span>
      ) : <p className={`min-w-0 truncate rounded-full px-4 py-2.5 text-[15px] font-bold ${GLASS}`}>{props.title}</p>}
      {props.flash ? <button type="button" data-testid="flash-camara" aria-pressed={props.flash.on} aria-label={props.flash.on ? 'Apagar el flash' : 'Prender el flash'} onClick={props.flash.toggle} className={`pointer-events-auto ${ROUND}`}>{props.flash.on ? <Zap size={22} /> : <ZapOff size={22} />}</button> : null}
    </div>
  );
}

export function Chips(props: { point: GeoPoint | null; logo: boolean; onLogo: () => void }) {
  return (
    <div className="flex items-start gap-2">
      <button type="button" data-testid="chip-logo" aria-pressed={props.logo} onClick={props.onLogo} className={`pointer-events-auto h-11 rounded-full px-4 text-[14px] font-semibold ${props.logo ? 'bg-white text-black' : GLASS}`}>Logo</button>
      {props.point ? <span className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${GLASS}`}><span className="h-2 w-2 rounded-full bg-en-linea" />GPS {precisionLabel(props.point)}</span> : null}
    </div>
  );
}

/** Bottom left of the picture: the same lines the server burns. */
export function StampOverlay({ stamp }: { stamp: Timemark }) {
  return (
    <div data-testid="sello-en-vivo" className={OVER_PICTURE}>
      <div className="flex items-center gap-3">
        <span className="text-[44px] font-bold leading-none tabular-nums">{stamp.hour}</span>
        <span className="w-1 self-stretch rounded bg-primary" />
        <span className="text-[15px] leading-tight"><b>{stamp.date}</b><br /><span className="opacity-85">{stamp.weekday}</span></span>
      </div>
      {stamp.address ? <p className="mt-1 truncate text-[15px] font-semibold">{stamp.address}</p> : null}
      {stamp.coords ? <p className="truncate text-[12px] opacity-85">{stamp.coords}</p> : null}
    </div>
  );
}

export const HintPill = ({ text }: { text: string | null }) => (text ? <p role="status" data-testid="aviso-camara" className={`rounded-[18px] px-4 py-2 text-center text-[15px] font-semibold ${GLASS}`}>{text}</p> : null);

type ShutterProps = { mode: CameraMode; recording: boolean; /** Nothing to shoot yet, or no more fit. */ resting: boolean; /** What was taken takes the gallery's place. */ thumb: ReactNode; onShoot: () => void; onFlip: () => void; /** Absent: only what is shot now. */ onGallery?: () => void };
/** Gallery or thumbnail · shutter · flip; while it records only the shutter stays, to stop. */
export function ShutterRow(props: ShutterProps) {
  const video = props.mode === 'video';
  const label = video ? (props.recording ? 'Detener el video' : 'Grabar video') : 'Tomar la foto';
  const aside = props.recording ? 'invisible' : '';
  return (
    <div className="grid w-full grid-cols-[1fr_84px_1fr] items-center justify-items-center">
      <span className={aside}>{props.thumb ?? (props.onGallery ? <button type="button" data-testid="galeria" aria-label="Elegir de la galería" onClick={props.onGallery} className={ROUND}><GalleryIcon size={22} /></button> : null)}</span>
      <button type="button" data-testid="disparador" aria-label={label} disabled={props.resting} onClick={props.onShoot} className="grid h-[84px] w-[84px] place-items-center rounded-full border-4 border-white transition-transform active:scale-95 disabled:opacity-40 motion-reduce:transition-none">
        <span className={props.recording ? 'h-8 w-8 rounded-md bg-red-600' : `h-[66px] w-[66px] rounded-full ${video ? 'bg-red-600' : 'bg-white'}`} />
      </button>
      <span className={aside}><button type="button" data-testid="girar-camara" aria-label="Cambiar de cámara" onClick={props.onFlip} className={ROUND}><RefreshCw size={22} /></button></span>
    </div>
  );
}

export function ModeTabs(props: { mode: CameraMode; onMode: (mode: CameraMode) => void }) {
  return (
    <div role="tablist" aria-label="Foto o video" className="flex gap-1">
      {(['picture', 'video'] as const).map((mode) => <button key={mode} type="button" role="tab" data-testid={`modo-${mode}`} aria-selected={props.mode === mode} onClick={() => props.onMode(mode)} className={`h-11 rounded-full px-5 text-[15px] font-bold ${OVER_PICTURE} ${props.mode === mode ? 'bg-white/20' : ''}`}>{mode === 'picture' ? 'Foto' : 'Video'}</button>)}
    </div>
  );
}

/** The only way out on the screen: «Cancelar» with nothing taken, «Listo · 3 fotos» after. */
export function DoneButton(props: { label: string; taken: boolean; onClick: () => void }) {
  return <button type="button" data-testid="btn-listo-camara" onClick={props.onClick} className={`${WIDE} ${props.taken ? 'bg-white text-black' : GLASS}`}>{props.taken ? <Check size={24} strokeWidth={3} /> : null}{props.label}</button>;
}

/** One photo is looked at before it is used. */
export function ReviewBar(props: { video: boolean; onRetake: () => void; onUse: () => void }) {
  return (
    <div className="flex w-full gap-2.5">
      <button type="button" data-testid="repetir-toma" onClick={props.onRetake} className={`${WIDE} ${GLASS}`}><RotateCcw size={20} />Repetir</button>
      <button type="button" data-testid="usar-toma" onClick={props.onUse} className={`${WIDE} bg-white text-black`}><Check size={22} strokeWidth={3} />{props.video ? 'Usar video' : 'Usar foto'}</button>
    </div>
  );
}
