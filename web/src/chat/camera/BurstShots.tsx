import { useState } from 'react';
import { ArrowLeft, Check, Loader2, X } from 'lucide-react';
import { takenLabel, type BurstShot, type BurstState } from '@lilachat/shared';
import { useBackCloses } from '../../pwa/useBackCloses';
import { GLASS } from './glass';
import type { Burst } from './useBurst';

const STATE_LABEL: Record<BurstState, string> = { sending: 'Subiendo', sent: 'Subida', kept: 'Sin señal', failed: 'No subió' };
const nameOf = (shot: BurstShot, index: number) => `${shot.video ? 'el video' : 'la foto'} ${index + 1}`;

function Picture({ shot, className }: { shot: BurstShot; className: string }) {
  return shot.video ? <video src={shot.uri} muted playsInline preload="metadata" className={className} /> : <img src={shot.uri} alt="" className={className} />;
}

/** The last one taken, round, with how many there are and a ring that turns while something goes up. */
export function BurstThumb(props: { shots: readonly BurstShot[]; /** The one just shot flies in; not the one left behind by a removal. */ flying: string | null; onOpen: () => void }) {
  const last = props.shots.at(-1);
  if (!last) return null;
  const sending = props.shots.some((shot) => shot.state === 'sending');
  const failed = props.shots.some((shot) => shot.state === 'failed');
  return (
    <button type="button" data-testid="miniatura-camara" aria-label={takenLabel(props.shots)} onClick={props.onOpen} className="relative h-[76px] w-[76px] shrink-0">
      <span className="absolute inset-1.5 overflow-hidden rounded-full bg-black/45"><Picture shot={last} className="h-full w-full object-cover" /></span>
      {last.key === props.flying ? <span key={last.key} aria-hidden className="camera-fly pointer-events-none absolute inset-1.5 overflow-hidden rounded-full"><Picture shot={last} className="h-full w-full object-cover" /></span> : null}
      <svg aria-hidden viewBox="0 0 76 76" className={`absolute inset-0 fill-none ${sending ? 'animate-spin motion-reduce:animate-none' : '-rotate-90'}`}>
        <circle cx="38" cy="38" r="35" strokeWidth="4" className="stroke-white/30" />
        <circle data-testid={sending ? 'anillo-subiendo' : undefined} cx="38" cy="38" r="35" strokeWidth="4" strokeLinecap="round" strokeDasharray="220" strokeDashoffset={sending ? 150 : 0} className={failed && !sending ? 'stroke-error' : 'stroke-white'} />
      </svg>
      <b className={`absolute -right-1 -top-1 grid h-[30px] min-w-[30px] place-items-center rounded-full px-2 text-[15px] tabular-nums ring-[3px] ring-black/40 ${failed ? 'bg-error text-white' : 'bg-white text-black'}`}>{props.shots.length}</b>
    </button>
  );
}

function TakenTile(props: { shot: BurstShot; index: number; removable: boolean; onOpen: () => void; onRemove: () => void }) {
  const { shot, index } = props;
  return (
    <div data-testid={`toma-${index}`} className="relative aspect-square overflow-hidden rounded-[20px] bg-surface-variant">
      <button type="button" aria-label={`Ver ${nameOf(shot, index)}`} onClick={props.onOpen} className="block h-full w-full"><Picture shot={shot} className="h-full w-full object-cover" /></button>
      <span className={`pointer-events-none absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold text-white ${shot.state === 'failed' ? 'bg-error' : 'bg-black/65'}`}>
        {shot.state === 'sending' ? <Loader2 size={12} className="animate-spin motion-reduce:animate-none" /> : shot.state === 'sent' ? <Check size={12} strokeWidth={3} /> : null}{STATE_LABEL[shot.state]}
      </span>
      {props.removable ? <button type="button" data-testid={`quitar-toma-${index}`} aria-label={`Quitar ${nameOf(shot, index)}`} onClick={props.onRemove} className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-white"><span className="grid h-8 w-8 place-items-center rounded-full bg-black/65"><X size={18} /></span></button> : null}
    </div>
  );
}

/** «Lo que tomaste»: the shots of this camera, over it, while it waits for the next one. */
export function TakenSheet({ burst, onClose }: { burst: Burst; onClose: () => void }) {
  const [viewing, setViewing] = useState<string | null>(null);
  useBackCloses(true, onClose);
  const { shots } = burst;
  const open = shots.find((shot) => shot.key === viewing);
  return (
    <div className="absolute inset-0 z-10 flex items-end justify-center bg-black/50 p-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Lo que tomaste" data-testid="lo-que-tomaste" onClick={(event) => event.stopPropagation()} className="flex max-h-[85%] w-full max-w-[520px] flex-col gap-3 rounded-[30px] bg-sheet p-4 text-on-surface">
        <h2 className="px-1 text-[19px] font-extrabold">{shots.length ? 'Lo que tomaste' : 'No queda ninguna'}</h2>
        {shots.length ? (
          <div className="grid min-h-0 grid-cols-3 gap-2 overflow-y-auto">
            {shots.map((shot, index) => <TakenTile key={shot.key} shot={shot} index={index} removable={burst.canRemove(shot.key)} onOpen={() => setViewing(shot.key)} onRemove={() => burst.remove(shot.key)} />)}
          </div>
        ) : null}
        {shots.length ? <p className="text-center text-[14px] text-on-surface-variant">Toca una para verla grande</p> : null}
        <button type="button" data-testid="seguir-tomando" onClick={onClose} className="min-h-[56px] shrink-0 rounded-[28px] bg-primary text-[17px] font-bold text-on-primary">Seguir tomando</button>
      </div>
      {open ? <BigShot shot={open} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

function BigShot({ shot, onClose }: { shot: BurstShot; onClose: () => void }) {
  useBackCloses(true, onClose);
  return (
    <div data-testid="toma-grande" className="absolute inset-0 bg-black" onClick={(event) => event.stopPropagation()}>
      {shot.video ? <video src={shot.uri} controls autoPlay playsInline className="h-full w-full object-contain" /> : <img src={shot.uri} alt="" className="h-full w-full object-contain" />}
      <button type="button" aria-label="Volver" onClick={onClose} className={`absolute left-4 top-[max(12px,env(safe-area-inset-top))] grid h-12 w-12 place-items-center rounded-full ${GLASS}`}><ArrowLeft size={22} /></button>
    </div>
  );
}
