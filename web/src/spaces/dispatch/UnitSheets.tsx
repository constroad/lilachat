import { useEffect, useState, type ReactNode } from 'react';
import { Minus, Plus, Search, UserPlus } from 'lucide-react';
import { emergencyPlate, finishRows, licenseLine, matchDrivers, matchTrucks, temperatureDraft, temperatureRead, temperatureStepped, temperatureToSave, temperatureTyped, type DispatchDesk, type DispatchOptions, type PlantDispatch } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { BADGE, CARD, CompanyMark, FIELD, InfoRow, MAIN_BUTTON, PickedCheck, SOFT_BUTTON } from './dispatchPieces';

type SheetProps = { desk: DispatchDesk; dispatch: PlantDispatch; onClose: () => void };
const ROW = 'flex min-h-[62px] w-full items-center gap-3 border-t border-outline/15 px-[18px] py-2 text-left first:border-t-0 hover:bg-on-surface/5 disabled:opacity-50';

export function Finder(props: { value: string; placeholder: string; testId: string; onChange: (value: string) => void }) {
  return (
    <label className="relative block">
      <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-on-surface-variant" />
      <input autoFocus data-testid={props.testId} value={props.value} placeholder={props.placeholder} aria-label={props.placeholder} onChange={(event) => props.onChange(event.target.value)} className={`${FIELD} pl-12`} />
    </label>
  );
}

export const TruckBadge = ({ m3, measured }: { m3: number | null; measured: boolean }) => (
  <span className={`${BADGE} ${measured ? 'bg-primary/10 text-primary' : 'bg-warning/15 text-warning'}`}>{measured && m3 !== null ? `${m3} m³` : 'Sin cubicaje'}</span>
);

/** Every sheet that writes closes only when Portal took it: refused, it stays with what was typed. */
export function PlateSheet({ desk, dispatch, options, onClose, onPicked }: SheetProps & { options: DispatchOptions; onPicked: (truckId: string) => void }) {
  const [typed, setTyped] = useState('');
  const found = matchTrucks(options.trucks, typed);
  const emergency = emergencyPlate(options.trucks, typed);
  const busy = Boolean(desk.state.busy);
  const pick = async (truckId: string) => (await desk.truck(truckId)) && (onPicked(truckId), onClose());
  return (
    <Overlay look="sheet" title="Buscar placa" onClose={onClose}>
      <div className="space-y-3">
        <Finder testId="buscar-placa" value={typed} placeholder="Escribe la placa" onChange={setTyped} />
        {emergency ? (
          <button type="button" data-testid="placa-de-emergencia" disabled={busy} onClick={() => void desk.emergencyTruck(emergency).then((done) => done && onClose())} className={`${ROW} rounded-[26px] bg-surface`}>
            <Plus size={22} className="text-primary" />
            <span><b className="block text-[16px]">Registrar «{emergency}» por emergencia</b><span className="text-sm text-on-surface-variant">Queda marcada para regularizar su cubicaje</span></span>
          </button>
        ) : null}
        <div className={`${CARD} empty:hidden`}>
          {found.map((truck) => (
            <button key={truck.id} type="button" data-testid={`placa-${truck.plate}`} disabled={busy} onClick={() => void pick(truck.id)} className={ROW}>
              <b className="flex-1 text-lg">{truck.plate}</b><TruckBadge {...truck} />{dispatch.truck?.id === truck.id ? <PickedCheck /> : null}
            </button>
          ))}
        </div>
        {found.length || emergency ? null : <p className="px-4 py-3 text-center text-sm text-on-surface-variant">Esa placa no está. Escríbela completa para registrarla por emergencia.</p>}
      </div>
    </Overlay>
  );
}

export function DriverSheet({ desk, options, onClose, onNew }: SheetProps & { options: DispatchOptions; onNew: () => void }) {
  const [typed, setTyped] = useState('');
  const found = matchDrivers(options.drivers, typed);
  return (
    <Overlay look="sheet" title="Buscar conductor" onClose={onClose}>
      <div className="space-y-3">
        <Finder testId="buscar-conductor" value={typed} placeholder="Nombre o fin de licencia" onChange={setTyped} />
        <div className={`${CARD} empty:hidden`}>
          {found.map((driver) => (
            <button key={driver.id} type="button" data-testid={`conductor-${driver.id}`} disabled={Boolean(desk.state.busy)} onClick={() => void desk.driver(driver.id).then((done) => done && onClose())} className={ROW}>
              <span className="min-w-0 flex-1"><b className="block truncate text-[17px]">{driver.name}</b><span className="text-sm text-on-surface-variant">{licenseLine(driver)}{driver.complete ? '' : ' · faltan datos'}</span></span>
            </button>
          ))}
        </div>
        <button type="button" data-testid="conductor-nuevo" onClick={() => (onClose(), onNew())} className={`${ROW} rounded-[26px] bg-surface`}><UserPlus size={22} className="text-primary" /><b className="text-[16px]">Registrar un conductor nuevo</b></button>
      </div>
    </Overlay>
  );
}

/** By hand, or correcting what the photo said: the person's number is the one kept. */
/** `shot`: the thermometer's photo and what is being read from it. It can be wrong, so the photo stays big beside the number and the person confirms. */
export type ThermometerShot = { preview: string; reading: Promise<{ value: number | null; message: string }> };
const SHOWS_READING_MS = 1_000;

export function TemperatureSheet({ desk, dispatch, shot, onAnother, onClose }: SheetProps & { shot: ThermometerShot | null; onAnother: () => void }) {
  const [draft, setDraft] = useState(() => temperatureDraft(dispatch.temperature, shot ? 'photo' : 'nothing'));
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!shot) return undefined;
    let here = true;
    setDraft(temperatureDraft(null, 'photo'));
    setHint('');
    // Turned off it answers at once: nobody sees a wait that leads nowhere.
    const slow = setTimeout(() => setHint('Leyendo el número… También puedes escribirlo.'), SHOWS_READING_MS);
    void shot.reading.then(({ value, message }) => {
      clearTimeout(slow);
      if (!here) return;
      setHint(message);
      if (value !== null) setDraft((before) => temperatureRead(before, value));
    });
    return () => {
      here = false;
      clearTimeout(slow);
    };
  }, [shot]);
  const save = temperatureToSave(draft);
  const asks = save?.source === 'photo';
  const round = 'grid h-16 w-16 shrink-0 place-items-center rounded-full bg-surface';
  return (
    <Overlay look="sheet" title={asks ? `¿Marca ${save.value} °C?` : 'Temperatura de salida'} onClose={onClose}>
      {shot ? <img src={shot.preview} alt="Foto del termómetro" data-testid="foto-a-confirmar" className="max-h-[38vh] w-full rounded-[22px] bg-surface object-contain" /> : null}
      <div className="flex items-center justify-center gap-4 py-4">
        <button type="button" aria-label="Bajar un grado" onClick={() => setDraft(temperatureStepped(draft, -1))} className={round}><Minus size={28} /></button>
        <label className="flex items-baseline gap-1"><input data-testid="temperatura" inputMode="decimal" aria-label="Temperatura en grados" placeholder="—" value={draft.typed} onChange={(event) => setDraft(temperatureTyped(draft, event.target.value))} className="w-32 bg-transparent text-center text-[52px] font-extrabold tabular-nums tracking-tight outline-none" /><small className="text-2xl font-bold text-on-surface-variant">°C</small></label>
        <button type="button" aria-label="Subir un grado" onClick={() => setDraft(temperatureStepped(draft, 1))} className={round}><Plus size={28} /></button>
      </div>
      {hint ? <p role="status" data-testid="aviso-lectura" className="pb-3 text-center text-sm text-on-surface-variant">{hint}</p> : null}
      <button type="button" data-testid="guardar-temperatura" disabled={Boolean(desk.state.busy) || !save} onClick={() => save && void desk.temperature(save.value, save.source).then((done) => done && onClose())} className={MAIN_BUTTON}>{!save ? 'Escribe entre 80 y 200 °C' : asks ? `Sí, ${save.value} °C` : `Guardar ${save.value} °C`}</button>
      {shot ? <button type="button" onClick={onAnother} className={`${SOFT_BUTTON} mt-2 w-full`}>Otra foto</button> : null}
    </Overlay>
  );
}

export function PlantSheet({ desk, dispatch, options, onClose }: SheetProps & { options: DispatchOptions }) {
  return (
    <Overlay look="sheet" title="Planta de despacho" onClose={onClose}>
      <div className={CARD}>
        {options.plants.map((plant) => (
          <button key={plant.id} type="button" disabled={Boolean(desk.state.busy)} onClick={() => void desk.plant(plant.id).then((done) => done && onClose())} className={ROW}><b className="flex-1 text-[17px]">{plant.name}</b>{dispatch.plant?.id === plant.id ? <PickedCheck /> : null}</button>
        ))}
      </div>
    </Overlay>
  );
}

/** The last look (prototype `salida`): the company first, since José could not tell whose unit it was (16/12). */
export function FinishSheet({ desk, dispatch, showCompany, onLast, onClose }: SheetProps & { showCompany: boolean; /** The order has no more units: its closing. */ onLast: () => void }) {
  const busy = desk.state.busy === 'finish';
  return (
    <Overlay look="sheet" title="¿Unidad lista para salir?" onClose={onClose}>
      <p className="px-2 pb-3 text-sm text-on-surface-variant">Revisa antes de confirmar. Esto genera el vale.</p>
      <div className={CARD} data-testid="hoja-de-salida">
        {showCompany ? <InfoRow label="Empresa"><CompanyMark company={dispatch.company} /></InfoRow> : null}
        {finishRows(dispatch).map((row) => <InfoRow key={row.label} label={row.label}>{row.value}</InfoRow>)}
      </div>
      <p className="px-3 py-3 text-center text-[13px] text-on-surface-variant">Se genera el vale PDF y se avisa al grupo de planta</p>
      <button type="button" data-testid="confirmar-salida" disabled={busy} onClick={() => void desk.finish().then((done) => (done?.last ? onLast() : onClose()))} className={MAIN_BUTTON}>{busy ? 'Confirmando…' : 'Confirmar salida'}</button>
      <button type="button" onClick={onClose} className="mt-1 min-h-[48px] w-full text-[15px] font-bold">Todavía no</button>
    </Overlay>
  );
}

export function QuestionSheet(props: { title: string; text: string; confirm: string; testId: string; busy: boolean; onConfirm: () => void; onClose: () => void; children?: ReactNode }) {
  return (
    <Overlay look="sheet" title={props.title} onClose={props.onClose}>
      <p className="px-2 pb-4 text-[15px] leading-6 text-on-surface-variant">{props.text}</p>
      {props.children}
      <button type="button" data-testid={props.testId} disabled={props.busy} onClick={props.onConfirm} className="min-h-[56px] w-full rounded-full bg-error text-[16px] font-bold text-background disabled:opacity-50">{props.confirm}</button>
      <button type="button" onClick={props.onClose} className={`${SOFT_BUTTON} mt-2 w-full`}>Volver</button>
    </Overlay>
  );
}
