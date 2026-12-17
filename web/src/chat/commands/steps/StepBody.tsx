import { useEffect, useRef, useState } from 'react';
import { Building2, FileText, HardHat, Loader2, Minus, Pencil, Plus } from 'lucide-react';
import { cardLabel, centimetersStep, filterChoiceOptions, isBlankAnswer, newestFirst, optionDatesLine, SEARCHABLE_FROM, showsDates, type ChoiceOption, type FormField, type FormStep, type StepSession, type StepSessionState } from '@lilachat/shared';
import { BigPhoto, PhotosStep, SnapButton, useStepPhotos, VoucherStep, type StepPhotoDeps } from './PhotoStep';
import { BigInput, BigOption, Hint, IconSquare, optionIcon, QuickAnswers, SearchBox, StepError, TankLevel, TextLink } from './stepPieces';

type ChoiceField = Extract<FormField, { kind: 'choice' }>;
type PhotoField = Extract<FormField, { kind: 'photo' }>;
type NumberField = Extract<FormField, { kind: 'number' }>;
type DateDefinition = Extract<FormField, { kind: 'date' }>;
type BodyProps = { step: FormStep; session: StepSession; state: StepSessionState; deps: StepPhotoDeps; recents: readonly string[]; onRetryLists: () => void };

/** From here a text is a note, not a plate. */
const LONG_TEXT = 120;
const PICKER_TYPE = { date: 'date', time: 'time', 'date-time': 'datetime-local' } as const;
const photoOf = (step: FormStep) => step.fields.find((field): field is PhotoField => field.kind === 'photo');

/** The answer area of a question, by how it is answered. The APK's twin has the same names. */
export function StepBody(props: BodyProps) {
  const { step, session, state } = props;
  if (step.waiting || (step.arrivesLater && state.lists !== 'ready')) return <ListsComing failed={state.lists !== 'loading'} onRetry={props.onRetryLists} />;
  if (step.look === 'voucher') {
    const shot = state.shots[step.key]?.[0];
    return <><VoucherStep field={photoOf(step)!} deps={props.deps} shot={shot} reading={state.reading === 'waiting' || state.reading === 'reading' || shot?.fileId === null} scanning={state.reading === 'reading'} /><StepError text={state.errors[step.key]} /></>;
  }
  if (step.look === 'card') return <CardStep {...props} />;
  if (step.look === 'target') return <TargetStep step={step} session={session} state={state} />;
  if (step.look === 'gauge') return <GaugeStep {...props} />;
  return <FieldStep {...props} field={step.fields[0]!} />;
}

/** The lists of the company just picked are on their way, or did not come. */
function ListsComing(props: { failed: boolean; onRetry: () => void }) {
  if (props.failed) return <><Hint>No pudimos traer las opciones. Revisa tu conexión.</Hint><TextLink testId="btn-reintentar-opciones" label="Intentar de nuevo" onClick={props.onRetry} /></>;
  return <div data-testid="cargando-opciones" role="status" className="flex flex-col items-center gap-3 py-10"><Loader2 size={34} className="animate-spin text-primary" /><Hint>Buscando las opciones…</Hint></div>;
}

export function StepDateInput(props: { field: DateDefinition; value: unknown; onChange: (value: string | undefined) => void; className?: string }) {
  return <input data-testid={`campo-${props.field.name}`} aria-label={props.field.label} type={PICKER_TYPE[props.field.mode]} value={typeof props.value === 'string' ? props.value : ''} onChange={(event) => props.onChange(event.target.value || undefined)} className={`min-h-[44px] w-full bg-transparent text-[19px] font-semibold outline-none ${props.className ?? ''}`} />;
}

function FieldStep(props: BodyProps & { field: FormField }) {
  const { field, step, session, state, recents } = props;
  const value = state.values[field.name];
  const error = <StepError text={state.errors[field.name]} />;
  switch (field.kind) {
    case 'choice': return <><OptionList field={field} step={step} value={value} recents={recents} onPick={(picked) => session.answer(step, { [field.name]: picked })} />{error}</>;
    case 'photo': return <><PhotosStep field={field} deps={props.deps} shots={state.shots[field.name] ?? []} />{error}</>;
    case 'date': return <label className="flex min-h-[84px] items-center rounded-[26px] bg-surface px-5"><StepDateInput field={field} value={value} onChange={(picked) => session.type({ [field.name]: picked })} /></label>;
    case 'number':
    case 'text': return <WrittenField {...props} field={field} />;
    default: return null;
  }
}

function WrittenField(props: BodyProps & { field: Extract<FormField, { kind: 'number' | 'text' }> }) {
  const { field, step, session, state } = props;
  const value = state.values[field.name];
  const isNumber = field.kind === 'number';
  const long = !isNumber && (field.multiline || (field.maxLength ?? 0) > LONG_TEXT);
  const typed = (text: string) => session.type({ [field.name]: text === '' ? undefined : text });
  const input = <BigInput testId={`campo-${field.name}`} value={value} placeholder={step.placeholder ?? (isNumber ? '0' : 'Escríbelo aquí')} unit={isNumber ? field.unit : undefined} inputMode={isNumber ? 'decimal' : 'text'} maxLength={isNumber ? undefined : field.maxLength} autoComplete="off" multiline={long} onChange={typed} onEnter={() => session.confirm(step)} />;
  const answers = <QuickAnswers options={[...new Set([...props.recents, ...(step.quick ?? [])])]} value={value} onPick={(text) => session.answer(step, { [field.name]: text })} />;
  // A number is typed first; a word is mostly picked.
  return <>{isNumber ? <>{input}{answers}</> : <>{answers}{input}</>}<StepError text={state.errors[field.name]} /></>;
}

/** What was used last first, with its line. */
function withRecents(options: readonly ChoiceOption[], recents: readonly string[]): ChoiceOption[] {
  const last = options.find((option) => option.value === recents[0]);
  return last ? [last, ...options.filter((option) => option !== last)] : [...options];
}

function OptionList(props: { field: ChoiceField; step: FormStep; value: unknown; recents: readonly string[]; search?: string; onPick: (value: string) => void }) {
  const { field, step } = props;
  const [query, setQuery] = useState('');
  const dated = showsDates(field.options);
  const shown = filterChoiceOptions(withRecents(dated ? newestFirst(field.options) : field.options, props.recents), query);
  if (!field.options.length) return <Hint>No hay opciones para elegir.</Hint>;
  return (
    <>
      {props.search !== undefined || field.options.length >= SEARCHABLE_FROM ? <SearchBox value={query} placeholder={props.search ?? 'Buscar'} onChange={setQuery} /> : null}
      {shown.map((option) => {
        const words = step.options?.[option.value];
        const icon = words?.icon ?? step.icon;
        const recent = option.value === props.recents[0] && step.recent;
        const lines = [option.sub ?? words?.sub, recent || undefined].filter((line): line is string => Boolean(line));
        const lead = option.level !== undefined ? <TankLevel level={option.level} color={option.color} /> : option.thumb ? <img src={option.thumb} alt="" className="h-[52px] w-[52px] shrink-0 rounded-[18px] object-cover" /> : icon === 'owner' ? <IconSquare initials={option.label} /> : <IconSquare icon={optionIcon(icon)} />;
        return <BigOption key={option.value} testId={`opcion-${field.name}-${option.value}`} title={option.label} lines={lines} dates={dated ? optionDatesLine(option) : undefined} lead={lead} picked={props.value === option.value} disabled={option.disabled} onClick={() => props.onPick(option.value)} />;
      })}
      {shown.length ? null : <Hint>{`No hay ninguno con «${query}»`}</Hint>}
    </>
  );
}

/** A photo and the number it shows: proposed when it was read, and always to write over. */
function GaugeStep({ step, session, state, deps }: BodyProps) {
  const photo = photoOf(step)!;
  const level = step.fields.find((field): field is NumberField => field.kind === 'number');
  const photos = useStepPhotos(photo, deps);
  const shots = state.shots[photo.name] ?? [];
  const reading = state.reading === 'reading';
  const error = <StepError text={state.errors[photo.name] ?? (level ? state.errors[level.name] : undefined)} />;
  const value = level ? state.values[level.name] : undefined;
  const move = (delta: number) => level && session.type({ [level.name]: centimetersStep(value, delta, level) });
  // Nothing was read: the number is what comes next, with the photo in sight.
  const input = useRef<HTMLInputElement>(null);
  const asked = useRef(false);
  const blank = isBlankAnswer(value);
  useEffect(() => {
    if (asked.current && state.reading === null && blank) input.current?.focus();
    asked.current = state.reading === 'waiting' || state.reading === 'reading';
  }, [state.reading, blank]);
  if (!shots.length) return <><SnapButton field={photo} photos={photos} />{error}{photos.inputs}</>;
  const round = 'grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full bg-surface';
  return (
    <>
      <BigPhoto uri={shots[0]!.uri} scanning={reading} label="Foto de la wincha" onRemove={() => session.removeShot(photo.name, shots[0]!.key)} />
      {level ? (
        <>
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <button type="button" data-testid="btn-menos" aria-label="Bajar un centímetro" onClick={() => move(-1)} className={round}><Minus size={32} /></button>
            <label className="flex min-w-0 items-baseline justify-center gap-1.5">
              <input ref={input} data-testid={`campo-${level.name}`} aria-label="Nivel en centímetros" onFocus={(event) => event.target.select()} inputMode="decimal" maxLength={6} value={String(value ?? '')} placeholder="0" onChange={(event) => session.type({ [level.name]: event.target.value || undefined })} onKeyDown={(event) => event.key === 'Enter' && session.confirm(step)} className="w-[150px] min-w-0 bg-transparent text-center text-[56px] font-extrabold tabular-nums tracking-[-0.04em] border-b-4 border-transparent outline-none placeholder:text-outline focus:border-primary" />
              <span className="text-[22px] font-bold text-on-surface-variant">{level.unit ?? ''}</span>
            </label>
            <button type="button" data-testid="btn-mas" aria-label="Subir un centímetro" onClick={() => move(1)} className={round}><Plus size={32} /></button>
          </div>
          <Hint>{state.reading === 'read' ? 'Si no es ese número, tócalo y escribe el correcto' : 'Toca el número y escribe lo que marca'}</Hint>
        </>
      ) : null}
      {shots.length > 1 ? <Hint>{`${shots.length} fotos de la wincha`}</Hint> : null}
      {!reading && shots.length < photo.max ? <TextLink testId={`campo-${photo.name}`} label="Agregar otra foto" onClick={photos.shoot} /> : null}
      {error}
      {photos.inputs}
    </>
  );
}

const CARD_PLACEHOLDERS: Readonly<Record<string, string>> = { monto: '0.00', metodo: 'Yape, transferencia…', referencia: 'Escríbelo si lo tienes' };
const CARD_LABELS: Readonly<Record<string, string>> = { monto: 'Monto', metodo: 'Cómo pagó' };

/** What the voucher says, each line a field: what was not read is marked. */
function CardStep({ step, session, state }: BodyProps) {
  const voucher = session.steps.find((one) => one.look === 'voucher');
  const shot = voucher && state.shots[voucher.key]?.[0];
  return (
    <>
      {voucher && shot ? (
        <div className="flex items-center gap-3.5 px-1.5">
          {shot.mime.startsWith('image/') ? <img src={shot.uri} alt="Voucher" className="h-[72px] w-[72px] shrink-0 rounded-[20px] object-cover" /> : <span className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[20px] bg-surface"><FileText size={30} /></span>}
          <div className="min-w-0">
            <p className="truncate text-[17px] font-bold">{shot.name ?? 'Foto del voucher'}</p>
            <button type="button" data-testid="btn-cambiar-voucher" onClick={() => session.open(voucher.key)} className="min-h-[48px] text-[16px] font-bold text-primary">Cambiar voucher</button>
          </div>
        </div>
      ) : null}
      <div className="shrink-0 overflow-hidden rounded-[26px] bg-surface">
        {step.fields.map((field, index) => {
          const missed = state.missed.includes(field.name);
          const label = CARD_LABELS[field.name] ?? field.label;
          const value = state.values[field.name];
          const money = field.kind === 'number';
          return (
            <label key={field.name} className={`block min-h-[78px] px-[18px] py-3 ${index ? 'border-t border-outline/15' : ''}`}>
              <span className={`block text-[15px] ${missed ? 'font-bold text-warning' : 'text-on-surface-variant'}`}>{cardLabel(label, field.name, state)}</span>
              {field.kind === 'date' ? <StepDateInput field={field} value={value} onChange={(picked) => session.type({ [field.name]: picked })} /> : (
                <span className={`flex items-center gap-2 ${money ? 'text-[25px] font-extrabold tracking-tight' : 'text-[19px] font-semibold'}`}>
                  {money ? <span>S/</span> : null}
                  <input data-testid={`campo-${field.name}`} aria-label={label} onFocus={(event) => money && event.target.select()} inputMode={money ? 'decimal' : 'text'} maxLength={field.kind === 'text' ? field.maxLength : undefined} value={String(value ?? '')} placeholder={CARD_PLACEHOLDERS[field.name] ?? 'Escríbelo aquí'} onChange={(event) => session.type({ [field.name]: event.target.value || undefined })} className="min-h-[38px] min-w-0 flex-1 bg-transparent outline-none placeholder:font-medium placeholder:text-on-surface-variant" />
                  <Pencil size={20} className="shrink-0 text-on-surface-variant" />
                </span>
              )}
              <StepError text={state.errors[field.name]} />
            </label>
          );
        })}
      </div>
      <Hint>{state.reading === 'read' ? 'Toca cualquier dato para corregirlo' : 'Copia los datos de tu voucher'}</Hint>
    </>
  );
}

/** A service or a project, one list at a time; with only one of them there is nothing to choose between. */
function TargetStep({ step, session, state }: Pick<BodyProps, 'step' | 'session' | 'state'>) {
  const lists = step.fields.filter((field): field is ChoiceField => field.kind === 'choice');
  const [tab, setTab] = useState(() => lists.find((field) => !isBlankAnswer(state.values[field.name]))?.name ?? lists[0]?.name);
  const field = lists.find((one) => one.name === tab) ?? lists[0];
  if (!field) return null;
  return (
    <>
      {lists.length > 1 ? (
        <div role="tablist" className="grid shrink-0 grid-cols-2 gap-2.5">
          {lists.map((one) => {
            const Icon = one.name === 'proyectoId' ? Building2 : HardHat;
            return <button key={one.name} type="button" role="tab" aria-selected={one === field} data-testid={`lista-${one.name}`} onClick={() => setTab(one.name)} className={`flex min-h-[72px] items-center justify-center gap-2.5 rounded-[26px] text-[18px] font-extrabold ${one === field ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-surface'}`}><Icon size={26} />{one.label}</button>;
          })}
        </div>
      ) : null}
      <OptionList key={field.name} field={field} step={step} value={state.values[field.name]} recents={[]} search={field.name === 'proyectoId' ? 'Buscar proyecto' : 'Buscar servicio o cliente'} onPick={(picked) => session.answer(step, { [field.name]: picked })} />
      <StepError text={state.errors[field.name] ?? state.errors[step.key]} />
    </>
  );
}
