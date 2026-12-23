import { createContext, useContext } from 'react';
import { AlertTriangle, Check, Clock, Folder, Loader2 } from 'lucide-react';
import { driveCopyChip, type SpaceClientService } from '@lilachat/shared';
import type { MensajeEnPantalla } from '../types';

/**
 * Under a photo, video or album of a client's channel: where it went in a service's Drive and how it is going
 * (José 22/12, prototype `.dchip`). A click opens «Cambiar en el Drive». Only for who sees the channel's Drive.
 */
export type DriveChipWebValue = { services: readonly SpaceClientService[]; open: (seqs: number[]) => void };
export const DriveChipWebContext = createContext<DriveChipWebValue | null>(null);

function StateMark({ state }: { state: string }) {
  if (state === 'saving') return <Loader2 size={15} aria-hidden className="shrink-0 animate-spin" />;
  if (state === 'queued') return <Clock size={15} aria-hidden className="shrink-0 text-warning" />;
  if (state === 'failed') return <AlertTriangle size={15} aria-hidden className="shrink-0 text-error" />;
  return (
    <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-en-linea text-on-avatar">
      <Check size={12} strokeWidth={3} aria-hidden />
    </span>
  );
}

export function DriveChipWeb({ mensaje, album, mio, edge }: { mensaje: MensajeEnPantalla; album?: readonly MensajeEnPantalla[]; mio: boolean; edge: boolean }) {
  const context = useContext(DriveChipWebContext);
  if (!context || mensaje.estado) return null;
  const items = album?.length ? album : [mensaje];
  const chip = driveCopyChip(items.map((one) => one.driveCopy), items.length, context.services);
  if (!chip) return null;
  const seqs = items.filter((one) => one.driveCopy).map((one) => one.seq);
  return (
    <div className={edge ? 'px-1.5 pt-1.5' : 'pt-1.5'}>
      <button type="button" data-testid={`drive-chip-${mensaje.seq}`} aria-label={`En el Drive: ${chip.label}. Cambiar`} onClick={(event) => { event.stopPropagation(); context.open(seqs); }} className={`flex min-h-[34px] w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-bold transition-colors ${mio ? 'bg-white/10 hover:bg-white/15' : 'bg-black/5 hover:bg-black/10'}`}>
        <Folder size={15} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{chip.label}</span>
        <StateMark state={chip.state} />
      </button>
    </div>
  );
}
