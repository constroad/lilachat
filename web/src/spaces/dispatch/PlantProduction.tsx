import { useState } from 'react';
import { Factory, Play } from 'lucide-react';
import { limaTime, tellProduction, type DispatchDesk, type DispatchPlace, type QueueCompany } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { keepPhoto } from './dispatchApi';
import { CompanyMark, MAIN_BUTTON, SOFT_BUTTON } from './dispatchPieces';
import { shoot } from './EvidenceGrid';

const PRODUCTION = { idle: 'Producción sin iniciar', running: 'Producción en marcha', ended: 'Producción terminada' } as const;
type Props = { desk: DispatchDesk; place: DispatchPlace; company: QueueCompany; onClose: () => void };

/** The photo, looked at before everybody in the plant's group gets it (prototype `inicio`). */
function StartSheet({ desk, place, company, file, named, onAnother, onClose }: Props & { file: File; named: boolean; onAnother: () => void }) {
  const [preview] = useState(() => URL.createObjectURL(file));
  const [sending, setSending] = useState(false);
  const send = async () => {
    setSending(true);
    const kept = await keepPhoto(place, file);
    if (!('photoId' in kept)) desk.say({ message: kept.message, failed: true });
    else if (await tellProduction(desk, company.id, { start: true, photoId: kept.photoId })) return onClose();
    setSending(false);
  };
  return (
    <Overlay look="sheet" title="Iniciar producción" onClose={onClose}>
      <div data-testid="hoja-iniciar-produccion" className="space-y-3">
        {named ? <div className="px-2"><CompanyMark company={company} /></div> : null}
        <img src={preview} alt="Planta" className="max-h-[42vh] w-full rounded-[22px] bg-surface object-contain" />
        <button type="button" data-testid="avisar-inicio" disabled={sending} onClick={() => void send()} className={MAIN_BUTTON}>{sending ? 'Enviando…' : 'Enviar aviso'}</button>
        <button type="button" disabled={sending} onClick={onAnother} className={`${SOFT_BUTTON} w-full`}>Tomarla otra vez</button>
      </div>
    </Overlay>
  );
}

function EndSheet({ desk, company, named, onClose }: Omit<Props, 'place'> & { named: boolean }) {
  return (
    <Overlay look="sheet" title="Fin de producción" onClose={onClose}>
      <div data-testid="hoja-terminar-produccion" className="space-y-4">
        {named ? <div className="px-2"><CompanyMark company={company} /></div> : null}
        <p className="px-2 text-[15px] leading-6 text-on-surface-variant">Se avisa al grupo de planta con las tareas de cierre: limpieza, poza, mediciones de tanques e informes.</p>
        <div className="grid grid-cols-[1fr_1.4fr] gap-2.5"><button type="button" onClick={onClose} className={SOFT_BUTTON}>Volver</button><button type="button" data-testid="avisar-fin" disabled={Boolean(desk.state.busy)} onClick={() => void tellProduction(desk, company.id, { start: false }).then((done) => done && onClose())} className={MAIN_BUTTON}>Enviar aviso</button></div>
      </div>
    </Overlay>
  );
}

/** How a company's production stands, and its next step in sight (prototype `cola`). It can end without having started here: the public page starts it too. */
export function Production({ desk, place, company, named, today }: Omit<Props, 'onClose'> & { named: boolean; today: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [ending, setEnding] = useState(false);
  const { state, since, by } = company.production;
  const detail = [since ? `Desde las ${limaTime(since)}` : '', by ?? ''].filter(Boolean).join(' · ') || (state === 'idle' ? 'Foto y aviso al grupo de planta' : '');
  const acts = company.canWrite && today && state !== 'ended';
  const take = () => shoot('production', setFile);
  return (
    <div className="space-y-2.5 border-t border-outline/15 px-4 py-3 first:border-t-0">
      <div className="flex items-center gap-3.5">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${state === 'running' ? 'bg-primary/10 text-primary' : 'bg-surface-variant'}`}>{state === 'running' ? <Play size={20} /> : <Factory size={20} />}</span>
        <span className="min-w-0 flex-1"><b className="block text-[16px]">{PRODUCTION[state]}</b>{detail ? <small className="block truncate text-[13px] text-on-surface-variant">{detail}</small> : null}</span>
        {named ? <CompanyMark company={company} /> : null}
      </div>
      {acts ? (
        <div className="flex gap-2">
          {state === 'idle' ? <button type="button" data-testid={`comenzar-produccion-${company.id}`} onClick={take} className={`${MAIN_BUTTON} min-h-[48px] flex-[1.4] text-[15px]`}>Comenzar</button> : null}
          <button type="button" data-testid={`terminar-produccion-${company.id}`} onClick={() => setEnding(true)} className={`${SOFT_BUTTON} min-h-[48px] flex-1`}>Terminar</button>
        </div>
      ) : null}
      {file ? <StartSheet key={file.lastModified} desk={desk} place={place} company={company} file={file} named={named} onAnother={take} onClose={() => setFile(null)} /> : null}
      {ending ? <EndSheet desk={desk} company={company} named={named} onClose={() => setEnding(false)} /> : null}
    </div>
  );
}
