import { createContext, useContext } from 'react';
import { AlertTriangle, Check, Clock, FileText, Loader2 } from 'lucide-react';
import { reportCopyChip } from '@lilachat/shared';
import { OpenServiceContext } from '../botBlocks/cardCommand';
import type { MensajeEnPantalla } from '../types';

/**
 * Under a photo or an album of a client's channel: the draft report (and tramo) it went to and how it is going (José
 * 23/12, prototype `.rchip`). A click opens «En el informe». Only for who sees the service's reports.
 */
/** `openReport`: the conversation's way to a service's report («Ver en el informe»), when this person has «Servicios». */
export type ReportChipWebValue = { open: (seqs: number[], openReport: ((serviceId: string, reportId?: string) => void) | null) => void };
export const ReportChipWebContext = createContext<ReportChipWebValue | null>(null);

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

export function ReportChipWeb({ mensaje, album, mio, edge }: { mensaje: MensajeEnPantalla; album?: readonly MensajeEnPantalla[]; mio: boolean; edge: boolean }) {
  const context = useContext(ReportChipWebContext);
  const openReport = useContext(OpenServiceContext);
  if (!context || mensaje.estado) return null;
  const items = album?.length ? album : [mensaje];
  const chip = reportCopyChip(items.map((one) => one.reportCopies), items.length);
  if (!chip) return null;
  const seqs = items.filter((one) => one.reportCopies?.length).map((one) => one.seq);
  return (
    <div className={edge ? 'px-1.5 pt-1.5' : 'pt-1.5'}>
      <button type="button" data-testid={`informe-chip-${mensaje.seq}`} aria-label={`En el informe: ${chip.label}. Ver o quitar`} onClick={(event) => { event.stopPropagation(); context.open(seqs, openReport); }} className={`flex min-h-[34px] w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-bold transition-colors motion-safe:animate-[obrix-report-chip_.32s_cubic-bezier(.2,.8,.2,1)] ${mio ? 'bg-white/10 hover:bg-white/15' : 'bg-black/5 hover:bg-black/10'}`}>
        <FileText size={15} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1 truncate">{chip.label}</span>
        <StateMark state={chip.state} />
      </button>
    </div>
  );
}
