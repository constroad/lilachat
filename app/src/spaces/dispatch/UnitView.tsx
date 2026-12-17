import { useState, type ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Image } from 'expo-image';
import { ArrowLeft, Camera, CheckCircle2, Factory, Pencil, Thermometer } from 'lucide-react-native';
import { canFinish, canOpenStep, unitStepNow, limaTime, loadOf, missingLine, stepIsDone, unitMarks, type DeskState, type DispatchDesk, type DispatchOptions, type DispatchPlace, type PlantDispatch, type PlantQueue, type ThermometerShot, type UnitStep } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { ClosingSheet } from './ClosingSheet';
import { shootThermometer } from './dispatchApi';
import { CARD, Checks, InfoRow, MainButton, MUTED, SiteLine, SoftButton } from './dispatchPieces';
import { EvidenceGrid } from './EvidenceGrid';
import { useRecentTrucks } from './recentTruckStore';
import { DriverSheet, FinishSheet, PlateSheet, TemperatureSheet } from './UnitSheets';
import { DriverStep, Stepper, TruckStep } from './UnitSteps';

type SheetName = 'plate' | 'driver' | 'temperature' | 'finish' | 'closing';
type Props = { desk: DispatchDesk; state: DeskState; place: DispatchPlace; queue: PlantQueue; dispatch: PlantDispatch; canWrite: boolean; showCompany: boolean; bottom: number };

const MARK_TONE = { out: 'bg-primary', this: 'bg-primary/40', waiting: 'bg-outline/20' } as const;
const SHORT_WINDOW = 500;
const PICTURE = { width: 80, height: 80, borderRadius: 18 };
const SOURCE = { photo: 'Leída de la foto', manual: 'Escrita a mano' } as const;

/** The client goes on the company's band; without it, here. */
function Summary({ queue, dispatch, showCompany }: Pick<Props, 'queue' | 'dispatch' | 'showCompany'>) {
  const colors = useColores();
  const { marks, line } = unitMarks(queue, dispatch);
  return (
    <>
      <View className="px-2"><Text className="text-[26px] font-extrabold text-on-surface">{loadOf(dispatch)}</Text>{showCompany || !dispatch.client ? null : <Text testID="cliente-del-despacho" className="text-[15px] font-semibold text-on-surface">{dispatch.client}</Text>}<SiteLine site={dispatch.site} /></View>
      {dispatch.plant ? <View testID="planta-del-despacho" className="min-h-[44px] flex-row items-center gap-2 self-start rounded-full bg-surface px-4"><Factory size={18} color={colors['on-surface']} /><Text className="text-[14px] font-bold text-on-surface">{dispatch.plant.name}</Text></View> : null}
      {dispatch.siteless ? <Text className="px-2 text-[14px] font-semibold text-warning">Planta sin asignar. Confirma que el pedido sale de aquí antes de comenzar.</Text> : null}
      <View className={`${CARD} px-[18px] py-4`}><Text className="text-[15px] font-bold text-on-surface">Avance del pedido de hoy</Text><View className="my-2.5 flex-row gap-1">{marks.map((mark, index) => <View key={index} className={`h-2 flex-1 rounded-full ${MARK_TONE[mark]}`} />)}</View><Text className={`text-[14px] ${MUTED}`}>{line}</Text></View>
    </>
  );
}

function TemperatureBox({ desk, place, dispatch, canWrite, onEdit }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; onEdit: (shot?: ThermometerShot) => void }) {
  const colors = useColores();
  if (dispatch.temperature !== null) {
    const picture = dispatch.files?.find((file) => file.thermometer);
    return (
      <View testID="temperatura-de-salida" className={`${CARD} flex-row items-center gap-3.5 p-3.5`}>
        {picture ? <Image source={{ uri: picture.thumbUrl }} style={PICTURE} /> : <View className="pl-2"><Thermometer size={26} color={colors.primary} /></View>}
        <View className="min-w-0 flex-1"><Text className={`text-[13px] ${MUTED}`}>Temperatura de salida</Text><Text className="text-[28px] font-bold text-on-surface">{dispatch.temperature} °C</Text>{dispatch.temperatureSource ? <Text className={`text-[13px] ${MUTED}`}>{SOURCE[dispatch.temperatureSource]}</Text> : null}</View>
        {canWrite ? <Pressable testID="corregir-temperatura" accessibilityLabel="Corregir la temperatura" onPress={() => onEdit()} className="h-12 w-12 items-center justify-center"><Pencil size={20} color={colors.primary} /></Pressable> : null}
      </View>
    );
  }
  if (!canWrite) return null;
  return (
    <View testID="temperatura-de-salida" className={`${CARD} gap-3 p-3.5`}>
      <View className="flex-row items-center gap-3 px-1"><Thermometer size={24} color={colors.primary} /><View className="min-w-0 flex-1"><Text className="text-[18px] font-bold text-on-surface">Temperatura de salida</Text><Text className={`text-[13px] ${MUTED}`}>Toma la foto del termómetro y confirma el número</Text></View></View>
      <View className="flex-row gap-2"><View className="flex-[1.6] flex-row"><MainButton testID="foto-del-termometro" label="Termómetro" icon={<Camera size={20} color={colors['on-primary']} />} onPress={() => void shootThermometer(desk, place, onEdit)} /></View><View className="flex-1"><SoftButton testID="temperatura-a-mano" label="A mano" onPress={() => onEdit()} /></View></View>
    </View>
  );
}

function Foot(props: { label: string; note?: string; disabled: boolean; testID: string; bottom: number; onBack?: () => void; onPress: () => void }) {
  const colors = useColores();
  return (
    <View className="gap-1.5 bg-background px-4 pt-2" style={{ paddingBottom: props.bottom + 12 }}>
      <View className="flex-row gap-2.5">{props.onBack ? <Pressable testID="paso-anterior" accessibilityLabel="Paso anterior" onPress={props.onBack} className="h-[60px] w-[60px] items-center justify-center rounded-full bg-surface"><ArrowLeft size={22} color={colors['on-surface']} /></Pressable> : null}<MainButton testID={props.testID} label={props.label} disabled={props.disabled} onPress={props.onPress} /></View>
      {props.note ? <Text testID="lo-que-falta" className={`text-center text-[13px] ${MUTED}`}>{props.note}</Text> : null}
    </View>
  );
}

const Scroll = ({ children, bottom = 0 }: { children: ReactNode; bottom?: number }) => <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 + bottom, gap: 12 }}>{children}</ScrollView>;

type StepsProps = Props & { options: DispatchOptions | undefined; recent: string[]; open: (sheet: SheetName) => void; adding: boolean; setAdding: (adding: boolean) => void; onTemperature: (shot?: ThermometerShot) => void };
function StepFoot({ state, dispatch, open, bottom, step, onStep }: StepsProps & { step: UnitStep; onStep: (step: UnitStep) => void }) {
  const uploading = state.uploads.some((one) => one.dispatchId === dispatch.id && !one.failed);
  const ready = canFinish(dispatch);
  const note = uploading ? 'Espera a que suban las fotos' : ready ? 'Se genera el vale y se avisa al grupo' : missingLine(dispatch.missing);
  if (step === 3) return <Foot testID="terminar-despacho" label="Terminar despacho" disabled={!ready || uploading || Boolean(state.busy)} note={note} bottom={bottom} onBack={() => onStep(2)} onPress={() => open('finish')} />;
  return <Foot testID="siguiente-paso" label="Continuar" disabled={!stepIsDone(dispatch, step) || Boolean(state.busy)} bottom={bottom} {...(step === 2 ? { onBack: () => onStep(1) } : {})} onPress={() => onStep(step === 1 ? 2 : 3)} />;
}

function Steps(props: StepsProps) {
  const { desk, dispatch, place, open } = props;
  const [chosen, setStep] = useState<UnitStep>(() => unitStepNow(dispatch));
  const setChosen = (next: UnitStep) => (Keyboard.dismiss(), setStep(next));
  const step = canOpenStep(dispatch, chosen) ? chosen : unitStepNow(dispatch);
  // On a turned phone a fixed foot would leave no room for the step itself: it goes at its end.
  const short = useWindowDimensions().height < SHORT_WINDOW;
  const foot = <StepFoot {...props} step={step} onStep={setChosen} />;
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <Scroll>
        <Stepper dispatch={dispatch} step={step} onStep={setChosen} />
        {dispatch.instruction && dispatch.truck ? <View testID="carga-de-tolva" className="rounded-[22px] bg-primary/10 px-[18px] py-3"><Text className="text-[13px] text-primary">Carga de la tolva, {dispatch.truck.plate}</Text><Text className="text-[18px] font-bold text-primary">{dispatch.instruction}</Text></View> : null}
        {step === 1 ? <TruckStep {...props} onSearch={() => open('plate')} /> : null}
        {step === 2 ? <DriverStep {...props} onSearch={() => open('driver')} /> : null}
        {step === 3 ? <><TemperatureBox desk={desk} place={place} dispatch={dispatch} canWrite onEdit={props.onTemperature} /><EvidenceGrid desk={desk} place={place} dispatch={dispatch} canWrite /><Checks dispatch={dispatch} /></> : null}
        {short ? foot : null}
      </Scroll>
      {short ? null : foot}
    </KeyboardAvoidingView>
  );
}

function Waiting({ desk, state, queue, dispatch, canWrite, showCompany, bottom }: Props) {
  return (
    <>
      <Scroll><Summary queue={queue} dispatch={dispatch} showCompany={showCompany} /><View className={CARD}><InfoRow first label="Se pedirá">Transporte, conductor, evidencias</InfoRow><InfoRow label="Al terminar">Vale PDF y aviso</InfoRow></View></Scroll>
      {canWrite ? <Foot testID="comenzar-despacho" label={state.busy === 'start' ? 'Comenzando…' : 'Comenzar despacho'} disabled={Boolean(state.busy)} bottom={bottom} onPress={() => void desk.start()} /> : null}
    </>
  );
}

/** Already out, or somebody else's to load: what it has, and its photos. */
function Out({ desk, place, queue, dispatch, canWrite, showCompany, bottom, onTemperature }: Props & { onTemperature: (shot?: ThermometerShot) => void }) {
  const colors = useColores();
  const left = dispatch.departedAt ? ` a las ${limaTime(dispatch.departedAt)}` : '';
  return (
    <Scroll bottom={bottom}>
      {dispatch.state === 'dispatched' ? <View testID="ya-despachado" className="flex-row items-center gap-3 rounded-[26px] bg-primary/10 px-[18px] py-4"><CheckCircle2 size={26} color={colors.primary} /><View className="min-w-0 flex-1"><Text className="text-[17px] font-bold text-primary">Despachado{left}</Text>{dispatch.voucher ? <Text className="text-[14px] text-primary">Vale {dispatch.voucher}</Text> : null}</View></View> : null}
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
  const [sheet, setShown] = useState<SheetName | null>(null);
  // Android leaves the keyboard up when the field it was writing in goes away (emulator, 16/12).
  const setSheet = (next: SheetName | null) => (Keyboard.dismiss(), setShown(next));
  const [adding, setAdding] = useState(false);
  const [shot, setShot] = useState<ThermometerShot | null>(null);
  const onTemperature = (taken?: ThermometerShot) => (setShot(taken ?? null), setSheet('temperature'));
  const { recent, remember } = useRecentTrucks(dispatch.company.id);
  const options = state.options[dispatch.company.id];
  const common = { desk, dispatch, onClose: () => setSheet(null) };
  const body = (): ReactNode => {
    if (dispatch.state === 'pending') return <Waiting {...props} />;
    if (dispatch.state === 'dispatched' || !canWrite) return <Out {...props} onTemperature={onTemperature} />;
    return <Steps key={dispatch.id} {...props} options={options} recent={recent} open={setSheet} adding={adding} setAdding={setAdding} onTemperature={onTemperature} />;
  };
  return (
    <>
      {body()}
      {sheet === 'plate' && options ? <PlateSheet {...common} options={options} onPicked={remember} /> : null}
      {sheet === 'driver' && options ? <DriverSheet {...common} options={options} onNew={() => setAdding(true)} /> : null}
      {sheet === 'temperature' ? <TemperatureSheet {...common} shot={shot} onAnother={() => void shootThermometer(desk, props.place, onTemperature)} /> : null}
      {sheet === 'finish' ? <FinishSheet {...common} showCompany={showCompany} onLast={() => setSheet('closing')} /> : null}
      {sheet === 'closing' ? <ClosingSheet {...common} /> : null}
    </>
  );
}
