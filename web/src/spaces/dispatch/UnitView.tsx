import { useBackCloses } from '../../pwa/useBackCloses';
import { useAskToClose } from '../../ui/useAskToClose';
import { useState, type ReactNode } from 'react';
import { ArrowLeft, Camera, Check, CheckCircle2, ChevronDown, Factory, Info, Pencil, Search, Thermometer } from 'lucide-react';
import { canFinish, canOpenStep, unitStepNow, limaTime, loadOf, missingLine, newDriverProblem, recentTrucks, stepIsDone, unitMarks, UNIT_STEPS, withRecentTruck, type DeskState, type DispatchDesk, type DispatchPlace, type DispatchOptions, type PlantDispatch, type PlantQueue, type ThermometerShot, type UnitStep } from '@lilachat/shared';
import { CARD, Checks, FIELD, InfoRow, MAIN_BUTTON, SiteLine, SOFT_BUTTON } from './dispatchPieces';
import { ClosingSheet } from './ClosingSheet';
import { readTemperature, uploadOf } from './dispatchApi';
import { EvidenceGrid, shoot } from './EvidenceGrid';
import { DriverSheet, FinishSheet, PlateSheet, TemperatureSheet, TruckBadge } from './UnitSheets';

const RECENT_KEY = (companyId: string) => `lilachat:dispatch-recent:${companyId}`;
const readRecent = (companyId: string): string[] => {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(RECENT_KEY(companyId)) ?? '[]');
    return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

type SheetName = 'plate' | 'driver' | 'temperature' | 'finish' | 'closing';
type Props = { desk: DispatchDesk; state: DeskState; place: DispatchPlace; queue: PlantQueue; dispatch: PlantDispatch; canWrite: boolean; showCompany: boolean };
/** `adding`: the new driver's three fields, opened from the step or from the search. */
type StepProps = Props & { options: DispatchOptions | undefined; open: (sheet: SheetName) => void; adding: boolean; setAdding: (adding: boolean) => void; onTemperature: (shot?: ThermometerShot) => void };

const Hint = ({ children }: { children: ReactNode }) => <p className="flex gap-2 px-2 text-sm leading-5 text-on-surface-variant"><Info size={18} className="mt-px shrink-0" />{children}</p>;
const LOOKUP = 'flex min-h-[64px] w-full items-center gap-3 rounded-[26px] bg-surface px-5 text-left text-[17px] font-semibold disabled:opacity-50';

/** The client goes on the company's band; without it, here. */
function Summary({ queue, dispatch, showCompany }: Pick<Props, 'queue' | 'dispatch' | 'showCompany'>) {
  const { marks, line } = unitMarks(queue, dispatch);
  const tone = { out: 'bg-primary', this: 'bg-primary/40', waiting: 'bg-outline/20' } as const;
  return (
    <>
      <div className="px-2"><h2 className="text-[26px] font-extrabold tracking-tight">{loadOf(dispatch)}</h2>{showCompany || !dispatch.client ? null : <p data-testid="cliente-del-despacho" className="text-[15px] font-semibold">{dispatch.client}</p>}<SiteLine site={dispatch.site} /></div>
      {dispatch.plant ? <span data-testid="planta-del-despacho" className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-surface px-4 text-sm font-bold"><Factory size={18} />{dispatch.plant.name}</span> : null}
      {dispatch.siteless ? <p className="px-2 text-sm font-semibold text-warning">Planta sin asignar. Confirma que el pedido sale de aquí antes de comenzar.</p> : null}
      <div className={`${CARD} px-[18px] py-4`}><b className="text-[15px]">Avance del pedido de hoy</b><div aria-hidden className="my-2.5 flex gap-1">{marks.map((mark, index) => <i key={index} className={`h-2 flex-1 rounded-full ${tone[mark]}`} />)}</div><span className="text-sm text-on-surface-variant">{line}</span></div>
    </>
  );
}

function Stepper({ dispatch, step, onStep }: { dispatch: PlantDispatch; step: UnitStep; onStep: (step: UnitStep) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {UNIT_STEPS.map((one) => {
        const done = stepIsDone(dispatch, one.step);
        return (
          <button key={one.step} type="button" data-testid={`paso-${one.step}`} aria-current={step === one.step ? 'step' : undefined} disabled={!canOpenStep(dispatch, one.step)} onClick={() => onStep(one.step)} className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-[22px] text-[13px] font-bold disabled:opacity-50 ${step === one.step ? 'bg-primary/10 text-primary' : 'bg-surface'}`}>
            <span className={`grid h-6 w-6 place-items-center rounded-full text-[13px] ${done ? 'bg-primary text-on-primary' : 'bg-surface-variant text-on-surface'}`}>{done ? <Check size={15} /> : one.step}</span>{one.label}
          </button>
        );
      })}
    </div>
  );
}

function TruckStep({ desk, state, dispatch, options, open }: StepProps) {
  const recent = options ? recentTrucks(options.trucks, readRecent(dispatch.company.id)) : [];
  return (
    <>
      <button type="button" data-testid="elegir-placa" disabled={!options} onClick={() => open('plate')} className={LOOKUP}><Search size={20} /><span className={`flex-1 ${dispatch.truck ? '' : 'font-normal text-on-surface-variant'}`}>{dispatch.truck?.plate ?? 'Buscar placa…'}</span><ChevronDown size={20} /></button>
      {recent.length ? <div className="flex items-center gap-2 overflow-x-auto"><span className="pl-2 text-[13px] text-on-surface-variant">Recientes</span>{recent.map((truck) => <button key={truck.id} type="button" disabled={Boolean(state.busy)} onClick={() => void desk.truck(truck.id)} className={`min-h-[44px] shrink-0 rounded-full px-4 text-sm font-bold ${dispatch.truck?.id === truck.id ? 'bg-primary text-on-primary' : 'bg-surface'}`}>{truck.plate}</button>)}</div> : null}
      {dispatch.truck ? <div className={`${CARD} px-[18px] py-4`}><div className="flex items-center justify-between"><b className="text-2xl">{dispatch.truck.plate}</b><TruckBadge {...dispatch.truck} /></div><p className="mt-1.5 text-sm text-on-surface-variant">{dispatch.truck.measured ? 'Cubicaje vigente, lista para cargar.' : 'Se puede despachar; queda marcada para regularizar.'}</p></div> : null}
      <Hint>¿Placa nueva? Escríbela en el buscador y ahí mismo la registras por emergencia.</Hint>
    </>
  );
}

const NO_DRIVER = { name: '', license: '', phone: '' };
function DriverStep({ desk, state, dispatch, options, open, adding, setAdding }: StepProps) {
  const [draft, setDraft] = useState(NO_DRIVER);
  const problem = newDriverProblem(draft);
  const { askToClose, dialog } = useAskToClose({ changed: Object.values(draft).some(Boolean), saving: false }, () => {
    setDraft(NO_DRIVER);
    setAdding(false);
  });
  useBackCloses(adding, askToClose);
  const field = (key: keyof typeof NO_DRIVER, label: string, placeholder: string, mode?: 'tel') => <input data-testid={`conductor-${key}`} aria-label={label} placeholder={placeholder} inputMode={mode} value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} className={FIELD} />;
  return (
    <>
      <button type="button" data-testid="elegir-conductor" disabled={!options} onClick={() => open('driver')} className={LOOKUP}><Search size={20} /><span className={`flex-1 truncate ${dispatch.driver ? '' : 'font-normal text-on-surface-variant'}`}>{dispatch.driver?.name ?? 'Buscar conductor…'}</span><ChevronDown size={20} /></button>
      {dispatch.driver && !dispatch.driver.complete ? <p className="px-2 text-sm font-semibold text-warning">A este conductor le falta la licencia o el teléfono. Regístralo de nuevo con sus tres datos.</p> : null}
      {adding ? (
        <div className="space-y-2">{field('name', 'Nombre del conductor', 'Nombre del conductor')}<div className="grid grid-cols-2 gap-2">{field('license', 'Licencia', 'Licencia')}{field('phone', 'Teléfono', 'Teléfono', 'tel')}</div>
          <button type="button" data-testid="guardar-conductor" disabled={Boolean(problem) || Boolean(state.busy)} onClick={() => void desk.newDriver(draft).then((done) => done && (setAdding(false), setDraft(NO_DRIVER)))} className={`${SOFT_BUTTON} w-full`}>Registrar conductor</button></div>
      ) : <button type="button" data-testid="conductor-nuevo-paso" onClick={() => setAdding(true)} className="min-h-[44px] px-2 text-left text-[15px] font-bold text-primary">Registrar un conductor nuevo</button>}
      <Hint>Si no aparece, escribe nombre, licencia y teléfono.</Hint>
      {dialog}
    </>
  );
}

/** The photo counts as evidence too, but only the one whose number is confirmed. */
const shootThermometer = (desk: DispatchDesk, place: DispatchPlace, onShot: (shot: ThermometerShot) => void): void =>
  shoot('thermometer', (file) => {
    const asked = uploadOf(place, file, true);
    onShot({ preview: asked.preview, reading: readTemperature(place, file), keep: () => void desk.upload(asked) });
  });

function TemperatureBox({ desk, place, dispatch, canWrite, onEdit }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; onEdit: (shot?: ThermometerShot) => void }) {
  if (dispatch.temperature !== null) {
    const picture = dispatch.files?.find((file) => file.thermometer);
    const source = { photo: 'Leída de la foto', manual: 'Escrita a mano' } as const;
    return (
      <div className={`${CARD} flex items-center gap-3.5 p-3.5`} data-testid="temperatura-de-salida">
        {picture ? <img src={picture.thumbUrl} alt="Termómetro" className="h-20 w-20 rounded-[18px] object-cover" /> : <Thermometer size={26} className="ml-2 text-primary" />}
        <span className="flex-1"><small className="block text-[13px] text-on-surface-variant">Temperatura de salida</small><b className="block text-[28px] leading-9">{dispatch.temperature} °C</b>{dispatch.temperatureSource ? <small className="text-[13px] text-on-surface-variant">{source[dispatch.temperatureSource]}</small> : null}</span>
        {canWrite ? <button type="button" aria-label="Corregir" data-testid="corregir-temperatura" onClick={() => onEdit()} className="grid h-11 w-11 place-items-center text-primary"><Pencil size={20} /></button> : null}
      </div>
    );
  }
  if (!canWrite) return null;
  return (
    <div className={`${CARD} p-3.5`} data-testid="temperatura-de-salida">
      <div className="mb-3 flex items-center gap-3 px-1"><Thermometer size={24} className="text-primary" /><span><b className="block text-lg">Temperatura de salida</b><small className="text-[13px] text-on-surface-variant">Toma la foto del termómetro y confirma el número</small></span></div>
      <div className="grid grid-cols-[1.6fr_1fr] gap-2"><button type="button" data-testid="foto-del-termometro" onClick={() => shootThermometer(desk, place, onEdit)} className={`${MAIN_BUTTON} min-h-[56px] text-[16px]`}><Camera size={20} />Termómetro</button><button type="button" data-testid="temperatura-a-mano" onClick={() => onEdit()} className={SOFT_BUTTON}>A mano</button></div>
    </div>
  );
}

function Foot({ label, note, disabled, testId, onBack, onPress }: { label: string; note?: string; disabled: boolean; testId: string; onBack?: () => void; onPress: () => void }) {
  return (
    <div className="shrink-0 space-y-1.5 bg-list px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2">
      <div className="flex gap-2.5">{onBack ? <button type="button" aria-label="Paso anterior" onClick={onBack} className="grid h-[60px] w-[60px] shrink-0 place-items-center rounded-full bg-surface"><ArrowLeft size={22} /></button> : null}<button type="button" data-testid={testId} disabled={disabled} onClick={onPress} className={MAIN_BUTTON}>{label}</button></div>
      {note ? <p data-testid="lo-que-falta" className="text-center text-[13px] text-on-surface-variant">{note}</p> : null}
    </div>
  );
}

const Scroll = ({ children }: { children: ReactNode }) => <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6">{children}</div>;

function Steps(props: StepProps) {
  const { desk, state, dispatch, place, open } = props;
  const [chosen, setChosen] = useState<UnitStep>(() => unitStepNow(dispatch));
  const step = canOpenStep(dispatch, chosen) ? chosen : unitStepNow(dispatch);
  const ready = canFinish(dispatch);
  const uploading = state.uploads.some((one) => one.dispatchId === dispatch.id && !one.failed);
  return (
    <>
      <Scroll>
        <Stepper dispatch={dispatch} step={step} onStep={setChosen} />
        {dispatch.instruction && dispatch.truck ? <div className="rounded-[22px] bg-primary/10 px-[18px] py-3 text-primary"><small className="block text-[13px]">Carga de la tolva, {dispatch.truck.plate}</small><b className="text-lg">{dispatch.instruction}</b></div> : null}
        {step === 1 ? <TruckStep {...props} /> : null}
        {step === 2 ? <DriverStep {...props} /> : null}
        {step === 3 ? <><TemperatureBox desk={desk} place={place} dispatch={dispatch} canWrite onEdit={props.onTemperature} /><EvidenceGrid desk={desk} place={place} dispatch={dispatch} canWrite /><Checks dispatch={dispatch} /></> : null}
      </Scroll>
      {step === 3
        ? <Foot testId="terminar-despacho" label="Terminar despacho" disabled={!ready || uploading || Boolean(state.busy)} note={uploading ? 'Espera a que suban las fotos' : ready ? 'Se genera el vale y se avisa al grupo' : missingLine(dispatch.missing)} onBack={() => setChosen(2)} onPress={() => open('finish')} />
        : <Foot testId="siguiente-paso" label="Continuar" disabled={!stepIsDone(dispatch, step) || Boolean(state.busy)} {...(step === 2 ? { onBack: () => setChosen(1) } : {})} onPress={() => setChosen(step === 1 ? 2 : 3)} />}
    </>
  );
}

function Pending({ desk, state, queue, dispatch, canWrite, showCompany }: Props) {
  return (
    <>
      <Scroll><Summary queue={queue} dispatch={dispatch} showCompany={showCompany} /><div className={CARD}><InfoRow label="Se pedirá">Transporte, conductor, evidencias</InfoRow><InfoRow label="Al terminar">Vale PDF y aviso</InfoRow></div></Scroll>
      {canWrite ? <Foot testId="comenzar-despacho" label={state.busy === 'start' ? 'Comenzando…' : 'Comenzar despacho'} disabled={Boolean(state.busy)} onPress={() => void desk.start()} /> : null}
    </>
  );
}

/** Already out, or somebody else's to load: what it has, and its photos. */
function Out({ desk, place, queue, dispatch, canWrite, showCompany, onTemperature }: Props & { onTemperature: (shot?: ThermometerShot) => void }) {
  return (
    <Scroll>
      {dispatch.state === 'dispatched' ? <div data-testid="ya-despachado" className="flex items-center gap-3 rounded-[26px] bg-primary/10 px-[18px] py-4 text-primary"><CheckCircle2 size={26} /><span><b className="block text-[17px]">Despachado{dispatch.departedAt ? ` a las ${limaTime(dispatch.departedAt)}` : ''}</b>{dispatch.voucher ? <small className="text-sm">Vale {dispatch.voucher}</small> : null}</span></div> : null}
      <Summary queue={queue} dispatch={dispatch} showCompany={showCompany} />
      <Checks dispatch={dispatch} />
      <TemperatureBox desk={desk} place={place} dispatch={dispatch} canWrite={canWrite} onEdit={onTemperature} />
      <EvidenceGrid desk={desk} place={place} dispatch={dispatch} canWrite={canWrite} />
    </Scroll>
  );
}

/** One unit: waiting, in its three steps, or already out (prototype `unidad`). */
export function UnitView(props: Props) {
  const { desk, state, dispatch, canWrite, showCompany } = props;
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [adding, setAdding] = useState(false);
  const [shot, setShot] = useState<ThermometerShot | null>(null);
  const onTemperature = (taken?: ThermometerShot) => (setShot(taken ?? null), setSheet('temperature'));
  const options = state.options[dispatch.company.id];
  const close = () => setSheet(null);
  const common = { desk, dispatch, onClose: close };
  const remember = (truckId: string) => localStorage.setItem(RECENT_KEY(dispatch.company.id), JSON.stringify(withRecentTruck(readRecent(dispatch.company.id), truckId)));
  const body = dispatch.state === 'pending'
    ? <Pending {...props} />
    : dispatch.state === 'dispatched' || !canWrite
      ? <Out {...props} onTemperature={onTemperature} />
      : <Steps key={dispatch.id} {...props} options={options} open={setSheet} adding={adding} setAdding={setAdding} onTemperature={onTemperature} />;
  return (
    <>
      {body}
      {sheet === 'plate' && options ? <PlateSheet {...common} options={options} onPicked={remember} /> : null}
      {sheet === 'driver' && options ? <DriverSheet {...common} options={options} onNew={() => setAdding(true)} /> : null}
      {sheet === 'temperature' ? <TemperatureSheet {...common} shot={shot} onAnother={() => shootThermometer(desk, props.place, onTemperature)} /> : null}
      {sheet === 'finish' ? <FinishSheet {...common} showCompany={showCompany} onLast={() => setSheet('closing')} /> : null}
      {sheet === 'closing' ? <ClosingSheet {...common} /> : null}
    </>
  );
}
