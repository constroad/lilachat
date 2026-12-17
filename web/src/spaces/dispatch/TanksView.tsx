import { useEffect, useState } from 'react';
import { Calculator, ChevronDown } from 'lucide-react';
import { gallonsLine, showsCompany, tankAdditive, tankFullness, tellAdditive, typedLevel, type DeskState, type DispatchDesk, type QueueCompany, type Tank, type TankAdditive } from '@lilachat/shared';
import { ListSkeleton } from '../../ui/ListCard';
import { CARD, CompanyMark, FIELD, MAIN_BUTTON, SOFT_BUTTON } from './dispatchPieces';

type Props = { desk: DispatchDesk; state: DeskState; company: QueueCompany };

/** The level in centimeters gives the gallons and the additive (Portal's own calculation); telling the group is a second, separate tap. */
function Additive({ desk, state, company, tank }: Props & { tank: Tank }) {
  const [typed, setTyped] = useState(tank.levelCm === null ? '' : String(tank.levelCm));
  const [result, setResult] = useState<(TankAdditive & { levelCm: number }) | null>(null);
  const level = typedLevel(typed);
  const calculate = async () => {
    if (level === null) return;
    const found = await tankAdditive(desk, company.id, tank.id, level);
    setResult(found && { ...found, levelCm: level });
  };
  return (
    <div className="space-y-2.5 px-[18px] pb-4">
      <div className="flex gap-2"><label className="relative flex-1"><input data-testid={`nivel-${tank.id}`} inputMode="decimal" aria-label="Nivel en centímetros" placeholder="Nivel" value={typed} onChange={(event) => (setTyped(event.target.value), setResult(null))} className={`${FIELD} bg-surface-variant pr-12`} /><span className="absolute right-5 top-1/2 -translate-y-1/2 text-on-surface-variant">cm</span></label><button type="button" data-testid={`calcular-${tank.id}`} disabled={level === null} onClick={() => void calculate()} className={`${SOFT_BUTTON} min-h-[60px] px-5`}>Calcular</button></div>
      {result ? (
        <div data-testid="resultado-aditivo" className="rounded-[22px] bg-primary/10 px-[18px] py-3 text-primary"><small className="block text-[13px]">Con {result.levelCm} cm hay {gallonsLine(result.gallons)}</small><b className="text-2xl">{result.additiveKg} kg de aditivo</b></div>
      ) : null}
      {result && company.canWrite ? <button type="button" data-testid="avisar-aditivo" disabled={Boolean(state.busy)} onClick={() => void tellAdditive(desk, company.id, tank.id, result.levelCm)} className={MAIN_BUTTON}>Avisar al grupo de planta</button> : null}
    </div>
  );
}

function TankCard(props: Props & { tank: Tank }) {
  const { tank } = props;
  const [open, setOpen] = useState(false);
  const full = tankFullness(tank);
  return (
    <div className={CARD}>
      <div className="flex items-center gap-4 p-[18px]">
        {full === null ? null : <span role="img" aria-label={`${full} % lleno`} className="flex h-24 w-14 shrink-0 items-end overflow-hidden rounded-2xl bg-outline/15"><i className={`block w-full ${tank.color ? '' : 'bg-primary'}`} style={{ height: `${full}%`, ...(tank.color ? { backgroundColor: tank.color } : {}) }} /></span>}
        <span className="min-w-0"><b className="block text-lg">{tank.name}</b><b className="mt-1 block text-2xl tabular-nums">{tank.gallons === null ? 'Sin medida' : gallonsLine(tank.gallons)}</b>{tank.usableGal === null ? null : <small className="text-sm text-on-surface-variant">Utilizables {gallonsLine(tank.usableGal)}</small>}</span>
      </div>
      {tank.takesAdditive ? <button type="button" aria-expanded={open} data-testid={`aditivo-${tank.id}`} onClick={() => setOpen(!open)} className="flex min-h-[58px] w-full items-center gap-3 border-t border-outline/15 px-[18px] text-left"><Calculator size={20} /><b className="flex-1 text-[15px]">Calcular aditivo</b><ChevronDown size={20} className={open ? 'rotate-180' : ''} /></button> : null}
      {open && tank.takesAdditive ? <Additive {...props} /> : null}
    </div>
  );
}

function CompanyTanks({ named, ...props }: Props & { named: boolean }) {
  const { desk, state, company } = props;
  useEffect(() => {
    void desk.loadTanks(company.id);
  }, [desk, company.id]);
  const tanks = state.tanks[company.id];
  return (
    <section className="space-y-3">
      {named ? <div className="px-2"><CompanyMark company={company} /></div> : null}
      {tanks ? tanks.map((tank) => <TankCard key={tank.id} {...props} tank={tank} />) : state.notice?.failed ? <button type="button" onClick={() => void desk.loadTanks(company.id)} className={`${SOFT_BUTTON} w-full`}>Volver a leer</button> : <ListSkeleton rows={2} testId="tanques-cargando" />}
      {tanks && !tanks.length ? <p className="py-4 text-center text-sm text-on-surface-variant">No hay tanques para mostrar.</p> : null}
    </section>
  );
}

/** «Tanques» (prototype `tanques`): only the companies that have them. */
export function TanksView({ desk, state }: Omit<Props, 'company'>) {
  const companies = (state.queue?.companies ?? []).filter((company) => company.tanks);
  return <div data-testid="tanques" className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-6">{companies.map((company) => <CompanyTanks key={company.id} desk={desk} state={state} company={company} named={Boolean(state.queue && showsCompany(state.queue))} />)}</div>;
}
