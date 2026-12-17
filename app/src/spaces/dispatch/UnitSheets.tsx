import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { Check, Minus, Plus, Search, UserPlus } from 'lucide-react-native';
import { emergencyPlate, figureIsLong, finishRows, licenseLine, matchDrivers, matchTrucks, saveTemperature, temperatureDraft, temperatureRead, temperatureStepped, temperatureTyped, temperatureWords, watchReading, type ThermometerShot, type DispatchDesk, type DispatchOptions, type PlantDispatch } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { SheetTitle } from '../../ui/SheetMenu';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useColores } from '../../ui/tema';
import { CARD, CompanyMark, DIVIDER, InfoRow, MainButton, MUTED, SoftButton } from './dispatchPieces';

type SheetProps = { desk: DispatchDesk; dispatch: PlantDispatch; onClose: () => void };
const ROW = 'min-h-[62px] flex-row items-center gap-3 px-[18px] py-2';
const LIST_SHARE = 0.6;
/** The text's own box: Android leaves room over and under it that cuts a 52 figure. */
const FIGURE = { fontVariant: ['tabular-nums' as const], includeFontPadding: false };

/** The floating card every sheet of this screen is. `typing`: it rises with the keyboard. */
export function DispatchSheet(props: { title: string; testID: string; typing?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet visible onClose={props.onClose} testID={props.testID} tone="background" className="px-3" dragArea="handle" keyboard={props.typing ? 'avoid' : 'dismiss'} bottomRoom={14}>
      <SheetTitle onClose={props.onClose}>{props.title}</SheetTitle>
      {props.children}
    </Sheet>
  );
}

export function Finder(props: { value: string; placeholder: string; testID: string; capitals?: boolean; onChange: (value: string) => void }) {
  const colors = useColores();
  return (
    <View className="min-h-[60px] flex-row items-center gap-3 rounded-[26px] bg-surface px-5">
      <Search size={20} color={colors['on-surface-variant']} />
      <TextInput testID={props.testID} autoFocus value={props.value} onChangeText={props.onChange} placeholder={props.placeholder} placeholderTextColor={colors['on-surface-variant']} autoCorrect={false} autoCapitalize={props.capitals ? 'characters' : 'words'} className="min-h-[56px] flex-1 text-[17px] font-semibold text-on-surface" />
    </View>
  );
}

export const TruckBadge = ({ m3, measured }: { m3: number | null; measured: boolean }) => (
  <View className={`rounded-full px-3 py-1 ${measured ? 'bg-primary/10' : 'bg-warning/15'}`}><Text className={`text-[13px] font-bold ${measured ? 'text-primary' : 'text-warning'}`}>{measured && m3 !== null ? `${m3} m³` : 'Sin cubicaje'}</Text></View>
);

/** The status bar, the sheet's title and its search, which the keyboard must not push out of the screen. */
const ABOVE_THE_LIST = 250;
const LIST_LEAST = 120;
export function Scroller({ children }: { children: ReactNode }) {
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardState((state) => (state.isVisible ? state.height : 0));
  const room = Math.max(LIST_LEAST, height - keyboard - ABOVE_THE_LIST);
  return <ScrollView style={{ maxHeight: Math.min(height * LIST_SHARE, room), flexShrink: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>{children}</ScrollView>;
}

/** Every sheet that writes closes only when Portal took it: refused, it stays with what was typed. */
export function PlateSheet({ desk, dispatch, options, onClose, onPicked }: SheetProps & { options: DispatchOptions; onPicked: (truckId: string) => void }) {
  const colors = useColores();
  const [typed, setTyped] = useState('');
  const found = matchTrucks(options.trucks, typed);
  const emergency = emergencyPlate(options.trucks, typed);
  const busy = Boolean(desk.state.busy);
  const pick = async (truckId: string) => (await desk.truck(truckId)) && (onPicked(truckId), onClose());
  return (
    <DispatchSheet title="Buscar placa" testID="hoja-placa" typing onClose={onClose}>
      <View className="gap-3">
        <Finder testID="buscar-placa" capitals value={typed} placeholder="Escribe la placa" onChange={setTyped} />
        {emergency ? (
          <Pressable testID="placa-de-emergencia" disabled={busy} onPress={() => void desk.emergencyTruck(emergency).then((done) => done && onClose())} className={`${ROW} rounded-[26px] bg-surface ${busy ? 'opacity-50' : ''}`}>
            <Plus size={22} color={colors.primary} />
            <View className="min-w-0 flex-1"><Text className="text-[16px] font-bold text-on-surface">Registrar «{emergency}» por emergencia</Text><Text className={`text-[14px] ${MUTED}`}>Queda marcada para regularizar su cubicaje</Text></View>
          </Pressable>
        ) : null}
        <Scroller>
          {found.length ? <View className={CARD}>{found.map((truck, index) => <Pressable key={truck.id} testID={`placa-${truck.plate}`} disabled={busy} onPress={() => void pick(truck.id)} className={`${ROW} ${index ? DIVIDER : ''}`}><Text className="flex-1 text-[18px] font-bold text-on-surface">{truck.plate}</Text><TruckBadge {...truck} />{dispatch.truck?.id === truck.id ? <Check size={22} color={colors.primary} /> : null}</Pressable>)}</View> : null}
          {found.length || emergency ? null : <Text className={`px-4 py-3 text-center text-[14px] ${MUTED}`}>Esa placa no está. Escríbela completa para registrarla por emergencia.</Text>}
        </Scroller>
      </View>
    </DispatchSheet>
  );
}

export function DriverSheet({ desk, options, onClose, onNew }: SheetProps & { options: DispatchOptions; onNew: () => void }) {
  const colors = useColores();
  const [typed, setTyped] = useState('');
  const found = matchDrivers(options.drivers, typed);
  return (
    <DispatchSheet title="Buscar conductor" testID="hoja-conductor" typing onClose={onClose}>
      <View className="gap-3">
        <Finder testID="buscar-conductor" value={typed} placeholder="Nombre o fin de licencia" onChange={setTyped} />
        <Scroller>
          {found.length ? <View className={CARD}>{found.map((driver, index) => <Pressable key={driver.id} testID={`conductor-${driver.id}`} disabled={Boolean(desk.state.busy)} onPress={() => void desk.driver(driver.id).then((done) => done && onClose())} className={`${ROW} ${index ? DIVIDER : ''}`}><View className="min-w-0 flex-1"><Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{driver.name}</Text><Text className={`text-[14px] ${MUTED}`}>{licenseLine(driver)}{driver.complete ? '' : ' · faltan datos'}</Text></View></Pressable>)}</View> : null}
          <Pressable testID="conductor-nuevo" onPress={() => { onClose(); onNew(); }} className={`${ROW} rounded-[26px] bg-surface`}><UserPlus size={22} color={colors.primary} /><Text className="text-[16px] font-bold text-on-surface">Registrar un conductor nuevo</Text></Pressable>
        </Scroller>
      </View>
    </DispatchSheet>
  );
}

/** By hand, or correcting what the photo said: the person's number is the one kept. */
const PHOTO_SHARE = 0.34;
const PHOTO_WHILE_TYPING = 110;
/** The reading can be wrong, so the photo stays big beside the number and the person confirms it. */
export function TemperatureSheet({ desk, dispatch, shot, onAnother, onClose }: SheetProps & { shot: ThermometerShot | null; onAnother: () => void }) {
  const colors = useColores();
  const { height } = useWindowDimensions();
  const typing = useKeyboardState((state) => state.isVisible);
  const [draft, setDraft] = useState(() => temperatureDraft(dispatch.temperature, shot ? 'photo' : 'nothing'));
  const [hint, setHint] = useState('');
  useEffect(() => {
    if (!shot) return undefined;
    setDraft(temperatureDraft(null, 'photo'));
    return watchReading(shot, { hint: setHint, read: (value) => setDraft((before) => temperatureRead(before, value)) });
  }, [shot]);
  const { title, button, save } = temperatureWords(draft);
  const round = 'h-[68px] w-[68px] items-center justify-center rounded-full bg-surface';
  return (
    <DispatchSheet title={title} testID="hoja-temperatura" typing onClose={onClose}>
      {shot ? <Image testID="foto-a-confirmar" accessibilityLabel="Foto del termómetro" source={{ uri: shot.preview }} contentFit="contain" style={{ width: '100%', height: typing ? PHOTO_WHILE_TYPING : height * PHOTO_SHARE, borderRadius: 22, backgroundColor: colors.surface }} /> : null}
      <View className="flex-row items-center justify-center gap-3 py-4">
        <Pressable testID="temperatura-menos" accessibilityLabel="Bajar un grado" onPress={() => setDraft(temperatureStepped(draft, -1))} className={round}><Minus size={30} color={colors['on-surface']} /></Pressable>
        <View className="flex-row items-baseline"><TextInput testID="temperatura" accessibilityLabel="Temperatura en grados" keyboardType="decimal-pad" selectTextOnFocus placeholder="—" placeholderTextColor={colors['on-surface-variant']} value={draft.typed} onChangeText={(text) => setDraft(temperatureTyped(draft, text))} style={FIGURE} className={`min-w-[128px] p-0 text-center ${figureIsLong(draft.typed) ? 'text-[40px]' : 'text-[52px]'} font-extrabold text-on-surface`} /><Text className={`text-[24px] font-bold ${MUTED}`}>°C</Text></View>
        <Pressable testID="temperatura-mas" accessibilityLabel="Subir un grado" onPress={() => setDraft(temperatureStepped(draft, 1))} className={round}><Plus size={30} color={colors['on-surface']} /></Pressable>
      </View>
      {hint ? <Text testID="aviso-lectura" accessibilityLiveRegion="polite" className={`pb-3 text-center text-[14px] ${MUTED}`}>{hint}</Text> : null}
      <View className="flex-row"><MainButton testID="guardar-temperatura" disabled={Boolean(desk.state.busy) || !save} label={button} onPress={() => void saveTemperature(desk, draft, shot).then((done) => done && onClose())} /></View>
      {shot ? <View className="mt-2"><SoftButton testID="otra-foto" label="Otra foto" onPress={onAnother} /></View> : null}
    </DispatchSheet>
  );
}

export function PlantSheet({ desk, dispatch, options, onClose }: SheetProps & { options: DispatchOptions }) {
  const colors = useColores();
  return (
    <DispatchSheet title="Planta de despacho" testID="hoja-planta" onClose={onClose}>
      <View className={CARD}>{options.plants.map((plant, index) => <Pressable key={plant.id} testID={`planta-${plant.id}`} disabled={Boolean(desk.state.busy)} onPress={() => void desk.plant(plant.id).then((done) => done && onClose())} className={`${ROW} ${index ? DIVIDER : ''}`}><Text className="flex-1 text-[17px] font-bold text-on-surface">{plant.name}</Text>{dispatch.plant?.id === plant.id ? <Check size={22} color={colors.primary} /> : null}</Pressable>)}</View>
    </DispatchSheet>
  );
}

/** The last look (prototype `salida`): the company first, since José could not tell whose unit it was (16/12). */
export function FinishSheet({ desk, dispatch, showCompany, onLast, onClose }: SheetProps & { showCompany: boolean; /** The order has no more units: its closing. */ onLast: () => void }) {
  const busy = desk.state.busy === 'finish';
  return (
    <DispatchSheet title="¿Unidad lista para salir?" testID="hoja-de-salida" onClose={onClose}>
      <Scroller>
        <Text className={`px-2 text-[14px] ${MUTED}`}>Revisa antes de confirmar. Esto genera el vale.</Text>
        <View className={CARD}>
          {showCompany ? <InfoRow first label="Empresa"><CompanyMark company={dispatch.company} /></InfoRow> : null}
          {finishRows(dispatch).map((row, index) => <InfoRow key={row.label} first={!showCompany && index === 0} label={row.label}>{row.value}</InfoRow>)}
        </View>
        <Text className={`px-3 text-center text-[13px] ${MUTED}`}>Se genera el vale PDF y se avisa al grupo de planta</Text>
      </Scroller>
      <View className="mt-3 flex-row"><MainButton testID="confirmar-salida" disabled={busy} label={busy ? 'Confirmando…' : 'Confirmar salida'} onPress={() => void desk.finish().then((done) => (done?.last ? onLast() : onClose()))} /></View>
      <Pressable testID="todavia-no" onPress={onClose} className="mt-1 min-h-[52px] items-center justify-center"><Text className="text-[16px] font-bold text-on-surface">Todavía no</Text></Pressable>
    </DispatchSheet>
  );
}

export function QuestionSheet(props: { title: string; text: string; confirm: string; testID: string; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <DispatchSheet title={props.title} testID={`hoja-${props.testID}`} onClose={props.onClose}>
      <Text className={`px-2 pb-4 text-[15px] leading-6 ${MUTED}`}>{props.text}</Text>
      <View className="flex-row"><MainButton danger testID={props.testID} disabled={props.busy} label={props.confirm} onPress={props.onConfirm} /></View>
      <View className="mt-2"><SoftButton testID="volver-sin-cambiar" label="Volver" onPress={props.onClose} /></View>
    </DispatchSheet>
  );
}
