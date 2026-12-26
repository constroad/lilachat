import { useEffect, useRef } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Pencil } from 'lucide-react';
import { metersLabel, stationLabel, tramoRecordLabel, type TramoRow } from '@lilachat/shared';

/** A whole tramo reads in the online green, like the prototype's «100 %». */
const DONE_PERCENT = 100;
const percentTone = (percent: number) => (percent >= DONE_PERCENT ? 'text-en-linea' : 'text-on-surface');

/** The row's icon: the start's circle, a line and the end's square, as the map draws them (pm-04). */
const EndsIcon = () => (
  <span aria-hidden className="flex shrink-0 items-center text-on-surface-variant">
    <span className="h-3 w-3 rounded-full border-2 border-current" /><span className="h-0.5 w-3 bg-current" /><span className="h-3 w-3 border-2 border-current" />
  </span>
);

/** «Tramos · 2»: each street of the layer with where it starts and ends; clicking one picks it on the map (pm-04). */
export function TramoRows(props: { rows: TramoRow[]; onPick: (streetId: string) => void }) {
  return (
    <section data-testid="capa-tramos" aria-label="Tramos">
      <h4 className="pb-1 text-[13px] font-bold text-on-surface-variant">Tramos · {props.rows.length}</h4>
      <ul>
        {props.rows.map((row) => (
          <li key={row.streetId} className="border-t border-outline/15">
            <button type="button" data-testid={`capa-calle-${row.streetId}`} onClick={() => props.onPick(row.streetId)} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left hover:bg-surface-variant/50">
              <EndsIcon />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold">{row.title}</span>
                <span data-testid={`tramo-progresivas-${row.span.number}`} className="block truncate font-mono text-[13px] text-on-surface-variant">{row.line}</span>
              </span>
              <span className={`text-[15px] font-extrabold tabular-nums ${percentTone(row.percent)}`}>{row.percentText}</span>
              <ChevronRight size={18} className="shrink-0 text-on-surface-variant" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type DetailProps = { row: TramoRow; others: TramoRow[]; color: string; onBack: () => void; onPick: (streetId: string) => void; onRecord?: (row: TramoRow) => void };

/** The picked tramo (pm-05): back, its name and percent, «Inicio → Fin», its length and progress, the others, and its action. */
export function TramoDetail(props: DetailProps) {
  const { row } = props;
  const top = useRef<HTMLDivElement>(null);
  // The sheet keeps the list's scroll: the picked tramo starts at its own head.
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start' });
  }, [row.streetId]);
  return (
    <div ref={top} data-testid="tramo-elegido" className="scroll-mt-14 space-y-3">
      <div className="flex items-center gap-3">
        <button type="button" data-testid="tramo-volver" aria-label="Volver a los tramos" onClick={props.onBack} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-variant hover:bg-outline/15"><ArrowLeft size={22} /></button>
        <h3 className="min-w-0 flex-1 truncate text-[22px] font-extrabold">{row.title}</h3>
        <span className={`text-[22px] font-extrabold tabular-nums ${percentTone(row.percent)}`}>{row.percentText}</span>
      </div>
      <div data-testid="tramo-inicio-fin" className="flex items-center justify-between rounded-[20px] bg-surface-variant px-4 py-3">
        <span><span className="block text-[13px] text-on-surface-variant">Inicio</span><b className="font-mono text-[22px]">{stationLabel(row.span.fromM)}</b></span>
        <ArrowRight size={20} className="text-on-surface-variant" />
        <span className="text-right"><span className="block text-[13px] text-on-surface-variant">Fin</span><b className="font-mono text-[22px]">{stationLabel(row.span.toM)}</b></span>
      </div>
      <div className="flex justify-between gap-3 text-[15px]">
        <span><span className="block text-[13px] text-on-surface-variant">Largo</span><b>{metersLabel(row.span.lengthM)}</b></span>
        <span className="min-w-0 text-right"><span className="block text-[13px] text-on-surface-variant">Avance</span><b>{row.amount}</b></span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-variant"><span className="block h-full rounded-full" style={{ width: `${Math.min(DONE_PERCENT, row.percent)}%`, backgroundColor: props.color }} /></div>
      {props.others.map((other) => (
        <button key={other.streetId} type="button" data-testid={`tramo-otro-${other.span.number}`} onClick={() => props.onPick(other.streetId)} className="flex min-h-[48px] w-full items-center gap-2 border-t border-outline/15 text-left text-[14px] text-on-surface-variant hover:text-on-surface">
          <span className="min-w-0 flex-1 truncate">{other.title} · {other.line}</span><ChevronRight size={18} className="shrink-0" />
        </button>
      ))}
      {props.onRecord ? (
        <button type="button" data-testid="tramo-registrar" onClick={() => props.onRecord?.(row)} className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-primary px-5 text-[16px] font-bold text-on-primary hover:opacity-90">
          <Pencil size={18} className="shrink-0" />{tramoRecordLabel(row)}
        </button>
      ) : null}
    </div>
  );
}
