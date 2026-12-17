import { useState } from 'react';
import { closePlantReport, closingFor, closingIsReady, type DispatchDesk, type PlantDispatch } from '@lilachat/shared';
import { loadPerfil } from '../../api';
import { Overlay } from '../../ui/Overlay';
import { CARD, FIELD, MAIN_BUTTON } from './dispatchPieces';

const NOTES_MAX = 1000;
const NAME_MAX = 80;

/** The order's last unit left: its plant report closes (prototype `ipp`). Responsible: who is dispatching, and it can be changed (José 16/12). */
export function ClosingSheet({ desk, dispatch, onClose }: { desk: DispatchDesk; dispatch: PlantDispatch; onClose: () => void }) {
  const [operator] = useState(() => loadPerfil()?.name?.trim() || 'Tú');
  const [draft, setDraft] = useState(() => closingFor(operator));
  const [changing, setChanging] = useState(false);
  const chip = (label: string, hadNotes: boolean) => <button type="button" aria-pressed={draft.hadNotes === hadNotes} data-testid={hadNotes ? 'hubo-observaciones' : 'sin-observaciones'} onClick={() => setDraft({ ...draft, hadNotes })} className={`min-h-[56px] rounded-full px-3 text-[15px] font-bold ${draft.hadNotes === hadNotes ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{label}</button>;
  return (
    <Overlay look="sheet" title="Cierre de planta" onClose={onClose} unsaved={Boolean(draft.notes) || draft.responsible !== operator}>
      <div data-testid="hoja-cierre" className="space-y-3">
        <p className="px-2 text-[15px] text-on-surface-variant">Todos los viajes del pedido quedaron completados.</p>
        {changing
          ? <input autoFocus aria-label="Responsable" data-testid="responsable" maxLength={NAME_MAX} value={draft.responsible} onChange={(event) => setDraft({ ...draft, responsible: event.target.value })} className={FIELD} />
          : <div className={`${CARD} flex min-h-[66px] items-center px-[18px]`}><span className="min-w-0 flex-1"><b className="block truncate text-[17px]">{draft.responsible}</b><small className="text-sm text-on-surface-variant">Responsable, quien despacha</small></span><button type="button" data-testid="cambiar-responsable" onClick={() => (setChanging(true), setDraft({ ...draft, responsible: '' }))} className="min-h-[44px] font-bold text-primary">Cambiar</button></div>}
        <p className="px-2 pt-1 text-[15px] font-bold">¿Hubo observaciones?</p>
        <div className="grid grid-cols-2 gap-2">{chip('Sin observaciones', false)}{chip('Sí hubo', true)}</div>
        {draft.hadNotes ? <textarea autoFocus aria-label="Observaciones" data-testid="observaciones" rows={3} maxLength={NOTES_MAX} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Escribe qué pasó" className={`${FIELD} py-4`} /> : null}
        <button type="button" data-testid="guardar-cierre" disabled={!closingIsReady(draft) || Boolean(desk.state.busy)} onClick={() => void closePlantReport(desk, dispatch.id, draft, operator).then((done) => done && onClose())} className={MAIN_BUTTON}>Guardar cierre</button>
        <button type="button" onClick={onClose} className="min-h-[48px] w-full text-[15px] font-bold">Omitir</button>
      </div>
    </Overlay>
  );
}
