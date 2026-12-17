import { CloudOff } from 'lucide-react';
import { editTitle, keptPlantLine, type DeskState, type DispatchDesk } from '@lilachat/shared';

/** Over the day and over a unit: since when the data is, what waits, and what Portal did not take, with its reason (José 17/12). */
export function KeptPlantLine({ desk, state }: { desk: DispatchDesk; state: DeskState }) {
  const line = keptPlantLine(state.kept);
  const refused = state.kept.edits.filter((one) => one.refused);
  if (!line && !refused.length) return null;
  return (
    <div className="shrink-0 space-y-2 px-4 pb-2">
      {line ? <p data-testid="despachos-sin-senal" role="status" className="flex items-center gap-2 rounded-[20px] bg-primary/10 px-4 py-2.5 text-[14px] font-semibold text-primary"><CloudOff size={17} className="shrink-0" aria-hidden />{line}</p> : null}
      {refused.map((edit) => (
        <div key={edit.id} data-testid="cambio-rechazado" className="flex items-center gap-3 rounded-[20px] bg-error/10 px-4 py-2 text-[14px] text-error">
          <span className="min-w-0 flex-1"><b>{editTitle(edit)}:</b> no se guardó. {edit.refused}</span>
          <button type="button" data-testid="descartar-cambio" onClick={() => void desk.discardEdit(edit.id)} className="min-h-[44px] shrink-0 font-bold">Entendido</button>
        </div>
      ))}
    </div>
  );
}
