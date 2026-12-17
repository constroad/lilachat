import { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Circle } from 'lucide-react';
import { labOrdersOf, labOrdersToFill, labTarget, showsCompany, toggleOrder, type DeskState, type DispatchDesk, type DispatchPlace, type LabOrder, type LabDay } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { ListSkeleton } from '../../ui/ListCard';
import { uploadOf } from './dispatchApi';
import { CARD, CompanyMark, MAIN_BUTTON, SOFT_BUTTON } from './dispatchPieces';
import { shoot } from './evidenceCamera';
import { EvidenceViewer, FileTile, PendingTile, TILE } from './EvidenceViewer';

type Props = { desk: DispatchDesk; place: DispatchPlace; state: DeskState };
const companyOf = (lab: LabDay, order: LabOrder) => lab.companies.find((company) => company.id === order.companyId);

/** One photo can belong to several orders of the day (prototype `labto`). */
function WhichOrders({ desk, place, lab, file, start, onAnother, onClose }: Omit<Props, 'state'> & { lab: LabDay; file: File; start: string[]; onAnother: () => void; onClose: () => void }) {
  const [asked] = useState(() => uploadOf(place, file, false));
  const [chosen, setChosen] = useState(start);
  return (
    <Overlay look="sheet" title="¿A qué pedidos va?" onClose={onClose} unsaved>
      <div data-testid="hoja-pedidos-laboratorio" className="space-y-3">
        {asked.kind === 'video' ? <video src={asked.preview} controls className="max-h-[34vh] w-full rounded-[22px]" /> : <img src={asked.preview} alt="Foto de laboratorio" className="max-h-[34vh] w-full rounded-[22px] bg-surface object-contain" />}
        <div className={CARD}>
          {labOrdersToFill(lab).map((order) => {
            const on = chosen.includes(order.id);
            return (
              <button key={order.id} type="button" role="checkbox" aria-checked={on} data-testid={`pedido-${order.id}`} onClick={() => setChosen(toggleOrder(chosen, order.id))} className="flex min-h-[66px] w-full items-center gap-3 border-t border-outline/15 px-[18px] text-left first:border-t-0">
                {on ? <CheckCircle2 size={26} className="shrink-0 text-primary" /> : <Circle size={26} className="shrink-0 text-on-surface-variant" />}
                <span className="min-w-0"><b className="block truncate text-[17px]">{order.client}</b><span className="block truncate text-sm text-on-surface-variant">{[order.mix, order.site].filter(Boolean).join(' · ')}</span></span>
              </button>
            );
          })}
        </div>
        <button type="button" data-testid="guardar-en-pedidos" disabled={!chosen.length} onClick={() => (void desk.upload(asked, labTarget(chosen)), onClose())} className={MAIN_BUTTON}>{chosen.length > 1 ? `Guardar en ${chosen.length} pedidos` : 'Guardar'}</button>
        <button type="button" onClick={onAnother} className={`${SOFT_BUTTON} w-full`}>Tomarla otra vez</button>
      </div>
    </Overlay>
  );
}

/** «Fotos de laboratorio» by order of the day (prototype `lab`). */
export function LabView({ desk, place, state }: Props) {
  const [taken, setTaken] = useState<{ file: File; start: string[] } | null>(null);
  const [viewing, setViewing] = useState<{ orderId: string; at: number } | null>(null);
  useEffect(() => {
    void desk.loadLab();
  }, [desk, state.day]);
  const { lab } = state;
  if (!lab) return state.notice?.failed ? <button type="button" onClick={() => void desk.loadLab()} className={`${SOFT_BUTTON} m-4`}>Volver a leer</button> : <div className="px-4"><ListSkeleton rows={4} testId="laboratorio-cargando" /></div>;
  const several = showsCompany(lab);
  const fillable = labOrdersToFill(lab).map((order) => order.id);
  const take = (start: string[]) => shoot('laboratory', (file) => setTaken({ file, start }));
  const opened = viewing ? lab.orders.find((order) => order.id === viewing.orderId) : undefined;
  return (
    <>
      <div data-testid="laboratorio" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6">
        <p className="px-2 text-sm text-on-surface-variant">Toma la foto y después eliges a qué pedidos va.</p>
        {lab.orders.map((order) => {
          const company = companyOf(lab, order);
          const waiting = state.uploads.filter((one) => labOrdersOf(one.dispatchId)?.includes(order.id));
          const mine = fillable.includes(order.id);
          return (
            <section key={order.id} className={`${CARD} p-3.5`}>
              <div className="flex items-center gap-2.5 px-1 pb-3"><span className="min-w-0 flex-1"><b className="block truncate text-[17px]">{order.client}</b><small className="block truncate text-[13px] text-on-surface-variant">{[order.mix, order.site].filter(Boolean).join(' · ')}</small></span>{several && company ? <CompanyMark company={company} /> : null}</div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {order.files.map((file, at) => <FileTile key={file.id} file={file} desk={desk} removable={mine} onOpen={() => setViewing({ orderId: order.id, at })} />)}
                {waiting.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} />)}
                {mine ? <button type="button" data-testid={`agregar-${order.id}`} onClick={() => take([order.id])} className={`${TILE} flex flex-col items-center justify-center gap-1.5 bg-surface-variant text-[14px] font-bold text-primary`}><Camera size={24} />Agregar</button> : null}
                {mine || order.files.length || waiting.length ? null : <p className="col-span-full px-1 text-sm text-on-surface-variant">Todavía sin fotos.</p>}
              </div>
            </section>
          );
        })}
        {lab.orders.length ? null : <p className="py-8 text-center text-sm text-on-surface-variant">No hay pedidos este día.</p>}
      </div>
      {fillable.length ? <div className="shrink-0 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2"><button type="button" data-testid="tomar-foto-laboratorio" onClick={() => take(fillable.length === 1 ? fillable : [])} className={MAIN_BUTTON}><Camera size={22} />Tomar foto</button></div> : null}
      {taken ? <WhichOrders key={`${taken.file.name}${taken.file.lastModified}`} desk={desk} place={place} lab={lab} file={taken.file} start={taken.start} onAnother={() => take(taken.start)} onClose={() => setTaken(null)} /> : null}
      {opened && viewing && opened.files.length ? <EvidenceViewer desk={desk} files={opened.files} at={Math.min(viewing.at, opened.files.length - 1)} canRemove canWrite={fillable.includes(opened.id)} onMove={(at) => setViewing({ ...viewing, at })} onClose={() => setViewing(null)} /> : null}
    </>
  );
}
