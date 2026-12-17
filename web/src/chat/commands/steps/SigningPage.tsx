import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Loader2, MapPin } from 'lucide-react';
import { filterChoiceOptions, geoPointOf, liveSelfieFieldOf, pickSigner, SEARCHABLE_FROM, signerFieldOf, signerLine, signingChoices, signingPlaceLine, signingView, type FormField, type GeoPoint, type StepSession, type StepSessionState } from '@lilachat/shared';
import { Avatar } from '../../../ui/Avatar';
import type { LiveSelfieHandle } from '../LiveSelfie';
import { useLiveSigning } from '../useLiveSigning';
import { usePlaceName, type PlaceLookup } from '../usePlaceName';
import type { StepUpload } from './PhotoStep';
import { RoundSelfie } from './RoundSelfie';
import { BigInput, BigOption, Hint, Question, SearchBox, StepButton, StepError, TextLink } from './stepPieces';
import { StepPage } from './StepPage';

type ChoiceField = Extract<FormField, { kind: 'choice' }>;
type SigningProps = { title: string; testId: string; session: StepSession; state: StepSessionState; waiting: boolean; /** What the app says about this person («Primero firma la salida de ayer»). */ note?: string; onUpload: StepUpload; onPlace?: PlaceLookup; onSend: (prepare: ReturnType<typeof useLiveSigning>) => void; onClose: () => void };

const AVATAR = 52;
const CLOCK_TICK_MS = 5_000;
const LOCATION_TIMEOUT_MS = 12_000;
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false });

/** Attendance (José 16/12): who, then one tap that takes the photo and signs. The APK's twin has the same names. */
export function SigningPage(props: SigningProps) {
  const signer = signerFieldOf(props.session.fields);
  const picked = signer ? props.state.values[signer.name] : undefined;
  if (signer && !picked) return <WhoPage {...props} signer={signer} />;
  return <SignPage key={String(picked ?? '')} {...props} />;
}

function WhoPage(props: SigningProps & { signer: ChoiceField }) {
  const { signer } = props;
  const [query, setQuery] = useState('');
  const shown = filterChoiceOptions(signer.options, query);
  return (
    <StepPage testId={props.testId} title={props.title} at="who" onBack={props.onClose} onClose={props.onClose}>
      <Question>¿Quién firma?</Question>
      {signer.options.length >= SEARCHABLE_FROM ? <SearchBox value={query} placeholder="Busca tu nombre" onChange={setQuery} /> : null}
      <div data-testid="quien-firma" className="flex flex-col gap-3">
        {shown.map((option) => <BigOption key={option.value} testId={`firmante-${option.value}`} title={option.label} lines={[signerLine(signer, option)].filter(Boolean)} lead={<Avatar name={option.label} size={AVATAR} />} disabled={option.disabled} onClick={() => pickSigner(props.session, option.value)} />)}
      </div>
      {shown.length ? null : <Hint>{query ? `Nadie se llama «${query}»` : 'No hay nadie en la lista.'}</Hint>}
    </StepPage>
  );
}

function SignPage(props: SigningProps) {
  const { session, state } = props;
  const selfie = useRef<LiveSelfieHandle>(null);
  const [live, location] = useMemo(() => [liveSelfieFieldOf(session.fields)!, session.fields.find((field) => field.kind === 'location')!], [session.fields]);
  const signing = useLiveSigning({ live, locationName: location.name, selfie, upload: props.onUpload });
  const { mark, note, person, rest, looking, busy, label, disabled, errors, cleared } = signingView(session, state, { waiting: props.waiting, phase: signing.phaseLabel });
  const leavePerson = () => (cleared ? session.type(cleared) : props.onClose());
  const footer = (
    <div className="space-y-2">
      {errors.map((error) => <StepError key={error} text={error} />)}
      <StepButton testId="btn-enviar-formulario" icon={Camera} label={label} busy={busy} disabled={disabled} onClick={() => props.onSend(signing)} />
    </div>
  );
  return (
    <StepPage testId={props.testId} title={props.title} at="sign" depth={cleared ? 2 : 1} onBack={busy ? () => undefined : leavePerson} onClose={props.onClose} footer={footer}>
      {person ? (
        <div data-testid="firmante-elegido" className="flex min-h-[76px] shrink-0 items-center gap-3 rounded-[26px] bg-surface pl-[18px] pr-2">
          <Avatar name={person.label} size={AVATAR} />
          <p className="min-w-0 flex-1 break-words text-[19px] font-bold">{person.label}</p>
          <button type="button" data-testid="cambiar-firmante" disabled={busy} onClick={leavePerson} className="min-h-[56px] shrink-0 px-3 text-[16px] font-bold text-primary">Cambiar</button>
        </div>
      ) : null}
      {props.note || note ? <p data-testid="aviso-de-la-firma" className="rounded-[26px] bg-surface px-[18px] py-4 text-[17px] font-bold">{props.note || note}</p> : null}
      {mark ? <Marks field={mark} value={state.values[mark.name]} looking={looking} disabled={busy} onPick={(value) => session.type({ [mark.name]: value })} /> : null}
      <div className="flex flex-col items-center gap-2"><RoundSelfie ref={selfie} testId={`campo-${live.name}`} /><ClockAndPlace onPlace={props.onPlace} /></div>
      {rest.map((field) => <SigningField key={field.name} field={field} session={session} state={state} />)}
    </StepPage>
  );
}

/** The marks of the day side by side; in a narrow window they go two by two. */
function Marks(props: { field: ChoiceField; value: unknown; looking: boolean; disabled: boolean; onPick: (value: string) => void }) {
  if (props.looking) return <div data-testid="cargando-marcas" role="status" className="flex min-h-[72px] items-center justify-center gap-3 rounded-[26px] bg-surface text-[16px] text-on-surface-variant"><Loader2 size={22} className="animate-spin text-primary" />Viendo qué te toca firmar…</div>;
  return (
    <div data-testid={`chips-${props.field.name}`} role="radiogroup" aria-label={props.field.label} className="grid shrink-0 auto-cols-fr grid-flow-col gap-1.5 max-[339px]:grid-flow-row max-[339px]:grid-cols-2">
      {signingChoices(props.field, props.value).map((choice) => {
        const on = choice.state === 'picked';
        const signed = choice.state === 'signed';
        return (
          <button key={choice.value} type="button" role="radio" aria-checked={on} aria-label={signed ? `${choice.label}, firmado a las ${choice.time}` : choice.label} data-testid={`opcion-${props.field.name}-${choice.value}`} disabled={signed || props.disabled} onClick={() => props.onPick(choice.value)} className={`flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-[22px] px-0.5 text-[15px] ${on ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-surface'}`}>
            <span className="max-w-full truncate font-bold tracking-tight">{choice.label}</span>
            {signed ? <span className="flex items-center gap-0.5 font-bold text-primary"><Check size={15} />{choice.time}</span> : on ? <span>Ahora</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The hour and the place of now; the signing reads the place again at the tap. */
function ClockAndPlace({ onPlace }: { onPlace?: PlaceLookup }) {
  const [now, setNow] = useState(() => new Date());
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [denied, setDenied] = useState(false);
  const place = usePlaceName(point, onPlace);
  const locate = () => {
    if (!navigator.geolocation) return setDenied(true);
    setDenied(false);
    navigator.geolocation.getCurrentPosition((position) => setPoint(geoPointOf(position.coords)), () => setDenied(true), { enableHighAccuracy: true, timeout: LOCATION_TIMEOUT_MS, maximumAge: 0 });
  };
  useEffect(() => {
    locate();
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex max-w-full flex-col items-center">
      <p className="text-[40px] font-extrabold leading-tight tabular-nums tracking-[-0.03em]">{CLOCK.format(now)}</p>
      {denied ? <TextLink testId="btn-reintentar-ubicacion" label="Permite la ubicación para firmar. Reintentar" onClick={locate} /> : <p data-testid="lugar-de-la-firma" className="flex items-center gap-1.5 px-3 text-center text-[15px] text-on-surface-variant"><MapPin size={18} className="shrink-0" />{signingPlaceLine(point, place)}</p>}
    </div>
  );
}

/** What else the app asks to sign: the activities when leaving, an employee's PIN in Portal's kiosk. */
function SigningField({ field, session, state }: { field: FormField; session: StepSession; state: StepSessionState }) {
  if (field.kind !== 'text' && field.kind !== 'number') return null;
  const label = field.name === 'actividades' ? '¿Qué hiciste hoy? (opcional)' : `${field.label}${field.required ? '' : ' (opcional)'}`;
  const secret = field.kind === 'text' && field.secret === true;
  return (
    <div>
      <BigInput testId={`campo-${field.name}`} value={state.values[field.name]} placeholder={label} type={secret ? 'password' : 'text'} autoComplete="off" inputMode={secret || field.kind === 'number' ? 'numeric' : 'text'} maxLength={field.kind === 'text' ? field.maxLength : undefined} multiline={field.kind === 'text' && !secret} onChange={(text) => session.type({ [field.name]: text === '' ? undefined : text })} />
      <StepError text={state.errors[field.name]} />
    </div>
  );
}
