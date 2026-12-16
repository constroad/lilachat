import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Camera, Check, MapPin } from 'lucide-react-native';
import { fieldText, filterChoiceOptions, geoPointOf, liveSelfieFieldOf, pickSigner, SEARCHABLE_FROM, signerFieldOf, signerLine, signingChoices, signingPlaceLine, signingView, type FormField, type GeoPoint, type StepSession, type StepSessionState } from '@lilachat/shared';
import { Avatar } from '../../../ui/Avatar';
import { useColores } from '../../../ui/tema';
import { useCurrentLocation } from '../../location/useCurrentLocation';
import type { LiveSelfieHandle } from '../LiveSelfie';
import { useLiveSigning } from '../useLiveSigning';
import { usePlaceName, type PlaceLookup } from '../usePlaceName';
import type { PhotoUpload } from '../AppFormFields';
import { RoundSelfie } from './RoundSelfie';
import { BigInput, BigOption, Hint, Question, SearchBox, StepButton, StepError, TextLink } from './stepPieces';
import { StepPage } from './StepPage';

type ChoiceField = Extract<FormField, { kind: 'choice' }>;
type PageProps = { title: string; testID: string; session: StepSession; state: StepSessionState; waiting: boolean; /** What the app says about this person («Primero firma la salida de ayer»). */ note?: string; onUpload: PhotoUpload; onPlace?: PlaceLookup; onSend: (prepare: ReturnType<typeof useLiveSigning>) => void; onClose: () => void };

const AVATAR = 52;
const SELFIE = 232;
/** A turned phone: the camera at the left, what is signed at the right. */
const SELFIE_LOW = 190;
const CLOCK_TICK_MS = 5_000;
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false });

/** Attendance (José 16/12): who, then one tap that takes the photo and signs. */
export function SigningPage(props: PageProps) {
  const signer = signerFieldOf(props.session.fields);
  const picked = signer ? props.state.values[signer.name] : undefined;
  if (signer && !picked) return <WhoPage {...props} signer={signer} />;
  return <SignPage key={String(picked ?? '')} {...props} />;
}

function WhoPage(props: PageProps & { signer: ChoiceField }) {
  const { signer } = props;
  const [query, setQuery] = useState('');
  const shown = filterChoiceOptions(signer.options, query);
  return (
    <StepPage testID={props.testID} title={props.title} onBack={props.onClose} onClose={props.onClose}>
      <Question>¿Quién firma?</Question>
      {signer.options.length >= SEARCHABLE_FROM ? <SearchBox value={query} placeholder="Busca tu nombre" onChange={setQuery} /> : null}
      <View testID="quien-firma" className="gap-3">
        {shown.map((option) => <BigOption key={option.value} testID={`firmante-${option.value}`} title={option.label} lines={[signerLine(signer, option)].filter(Boolean)} lead={<Avatar nombre={option.label} tamano={AVATAR} />} disabled={option.disabled} onPress={() => pickSigner(props.session, option.value)} />)}
      </View>
      {shown.length ? null : <Hint>{query ? `Nadie se llama «${query}»` : 'No hay nadie en la lista.'}</Hint>}
    </StepPage>
  );
}

function SignPage(props: PageProps) {
  const { session, state } = props;
  const { width, height } = useWindowDimensions();
  const low = width > height && height < 600;
  const selfie = useRef<LiveSelfieHandle>(null);
  const [live, location] = useMemo(() => [liveSelfieFieldOf(session.fields)!, session.fields.find((field) => field.kind === 'location')!], [session.fields]);
  const signing = useLiveSigning({ live, locationName: location.name, selfie, upload: props.onUpload });
  const { mark, note, person, rest, looking, busy, label, disabled, errors, cleared } = signingView(session, state, { waiting: props.waiting, phase: signing.phaseLabel });
  const leavePerson = () => (cleared ? session.type(cleared) : props.onClose());
  const camera = <View className="items-center gap-2"><RoundSelfie ref={selfie} testID={`campo-${live.name}`} size={low ? SELFIE_LOW : SELFIE} /><ClockAndPlace onPlace={props.onPlace} /></View>;
  const marks = (
    <>
      {person ? <SignerRow name={person.label} disabled={busy} onChange={leavePerson} /> : null}
      {props.note || note ? <View testID="aviso-de-la-firma" className="rounded-[26px] bg-surface px-[18px] py-4"><Text className="text-[17px] font-bold text-on-surface">{props.note || note}</Text></View> : null}
      {mark ? <Marks field={mark} value={state.values[mark.name]} looking={looking} disabled={busy} onPick={(value) => session.type({ [mark.name]: value })} /> : null}
    </>
  );
  const others = rest.map((field) => <SigningField key={field.name} field={field} session={session} state={state} />);
  const footer = (
    <View className="gap-2">
      {errors.map((error) => <StepError key={error} text={error} />)}
      <StepButton testID="btn-enviar-formulario" icon={Camera} label={label} busy={busy} disabled={disabled} onPress={() => props.onSend(signing)} />
    </View>
  );
  return (
    <StepPage testID={props.testID} title={props.title} onBack={busy ? () => undefined : leavePerson} onClose={props.onClose} footer={low ? undefined : footer}>
      {low ? <View className="flex-row gap-4"><View>{camera}</View><View className="min-w-0 flex-1 gap-3">{marks}{others}{footer}</View></View> : <>{marks}{camera}{others}</>}
    </StepPage>
  );
}

function SignerRow(props: { name: string; disabled: boolean; onChange: () => void }) {
  return (
    <View testID="firmante-elegido" className="min-h-[76px] flex-row items-center gap-3 rounded-[26px] bg-surface pl-[18px] pr-2">
      <Avatar nombre={props.name} tamano={AVATAR} />
      <Text numberOfLines={2} className="min-w-0 flex-1 text-[19px] font-bold text-on-surface">{props.name}</Text>
      <Pressable testID="cambiar-firmante" accessibilityRole="button" disabled={props.disabled} onPress={props.onChange} className="min-h-[56px] justify-center px-3"><Text className="text-[16px] font-bold text-primary">Cambiar</Text></Pressable>
    </View>
  );
}

/** The marks of the day side by side; with a large system font they go two by two. */
function Marks(props: { field: ChoiceField; value: unknown; looking: boolean; disabled: boolean; onPick: (value: string) => void }) {
  const colors = useColores();
  const { fontScale } = useWindowDimensions();
  if (props.looking) return <View testID="cargando-marcas" className="min-h-[72px] flex-row items-center justify-center gap-3 rounded-[26px] bg-surface"><ActivityIndicator color={colors.primary} /><Text className="text-[16px] text-on-surface-variant">Viendo qué te toca firmar…</Text></View>;
  const choices = signingChoices(props.field, props.value);
  const perRow = fontScale > 1.15 || choices.length > 4 ? 2 : choices.length;
  return (
    <View testID={`chips-${props.field.name}`} accessibilityRole="radiogroup" className="flex-row flex-wrap justify-between gap-y-1.5">
      {choices.map((choice) => {
        const on = choice.state === 'picked';
        const signed = choice.state === 'signed';
        return (
          <Pressable key={choice.value} testID={`opcion-${props.field.name}-${choice.value}`} accessibilityRole="radio" accessibilityLabel={signed ? `${choice.label}, firmado a las ${choice.time}` : choice.label} accessibilityState={{ checked: on, disabled: signed || props.disabled }} disabled={signed || props.disabled} onPress={() => props.onPick(choice.value)} className={`min-h-[72px] items-center justify-center gap-0.5 rounded-[22px] px-0.5 ${on ? 'bg-burbuja-propia' : 'bg-surface'}`} style={{ width: `${100 / perRow - 1.4}%` }}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} className={`text-[15px] font-bold ${on ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{choice.label}</Text>
            {signed ? <View className="flex-row items-center gap-0.5"><Check size={15} color={colors.primary} /><Text className="text-[15px] font-bold text-primary">{choice.time}</Text></View> : on ? <Text className="text-[15px] text-on-burbuja-propia">Ahora</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The hour and the place of now; the signing reads the place again at the tap. */
function ClockAndPlace({ onPlace }: { onPlace?: PlaceLookup }) {
  const colors = useColores();
  const [now, setNow] = useState(() => new Date());
  const { current, retry } = useCurrentLocation(true);
  const point: GeoPoint | null = current.state === 'ready' ? geoPointOf({ latitude: current.location.lat, longitude: current.location.lng, accuracy: current.location.accuracy ?? 0 }) : null;
  const place = usePlaceName(point, onPlace);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <View className="max-w-full items-center">
      <Text className="text-[40px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'], letterSpacing: -1 }}>{CLOCK.format(now)}</Text>
      {current.state === 'denied' ? <TextLink testID="btn-permitir-ubicacion" label="Permite la ubicación para firmar" onPress={() => void Linking.openSettings()} />
        : current.state === 'error' ? <TextLink testID="btn-reintentar-ubicacion" label="No se pudo leer tu ubicación. Reintentar" onPress={retry} />
        : <View testID="lugar-de-la-firma" className="flex-row items-center gap-1.5 px-3"><MapPin size={18} color={colors['on-surface-variant']} /><Text className="flex-shrink text-center text-[15px] text-on-surface-variant">{signingPlaceLine(point, place)}</Text></View>}
    </View>
  );
}

/** What else the app asks to sign: the activities when leaving, an employee's PIN in Portal's kiosk. */
function SigningField({ field, session, state }: { field: FormField; session: StepSession; state: StepSessionState }): ReactNode {
  if (field.kind !== 'text' && field.kind !== 'number') return null;
  const label = field.name === 'actividades' ? '¿Qué hiciste hoy? (opcional)' : `${field.label}${field.required ? '' : ' (opcional)'}`;
  const secret = field.kind === 'text' && field.secret === true;
  return (
    <View>
      <BigInput testID={`campo-${field.name}`} value={fieldText({ ...field, unit: undefined } as FormField, state.values[field.name], { now: new Date(), files: {} })} placeholder={label} secureTextEntry={secret} keyboardType={secret || field.kind === 'number' ? 'number-pad' : 'default'} maxLength={field.kind === 'text' ? field.maxLength : undefined} multiline={field.kind === 'text' && !secret} onChange={(text) => session.type({ [field.name]: text === '' ? undefined : text })} />
      <StepError text={state.errors[field.name]} />
    </View>
  );
}
