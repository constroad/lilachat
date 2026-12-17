import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View, type TextInput } from 'react-native';
import { Building2, FileText, HardHat, Minus, Pencil, Plus } from 'lucide-react-native';
import { cardLabel, centimetersStep, filterChoiceOptions, isBlankAnswer, newestFirst, optionDatesLine, SEARCHABLE_FROM, showsDates, type ChoiceOption, type FormField, type FormStep, type StepSession, type StepSessionState } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { BigPhoto, PhotosStep, SnapButton, useStepPhotos, VoucherStep, type StepPhotoDeps } from './PhotoStep';
import { BigInput, BigOption, Hint, IconSquare, optionIcon, QuickAnswers, SearchBox, StepError, TankLevel, TextLink } from './stepPieces';
import { OwnedTextInput } from './OwnedTextInput';
import { StepDate } from './StepDate';

type ChoiceField = Extract<FormField, { kind: 'choice' }>;
type PhotoField = Extract<FormField, { kind: 'photo' }>;
type NumberField = Extract<FormField, { kind: 'number' }>;
type BodyProps = { step: FormStep; session: StepSession; state: StepSessionState; deps: StepPhotoDeps; recents: readonly string[]; onRetryLists: () => void };

const photoOf = (step: FormStep) => step.fields.find((field): field is PhotoField => field.kind === 'photo');

/** The answer area of a question, by how it is answered. */
export function StepBody(props: BodyProps) {
  const { step, session, state } = props;
  if (step.waiting || (step.arrivesLater && state.lists !== 'ready')) return <ListsComing failed={state.lists !== 'loading'} onRetry={props.onRetryLists} />;
  if (step.look === 'voucher') {
    const shot = state.shots[step.key]?.[0];
    const busy = state.reading === 'waiting' || state.reading === 'reading' || shot?.fileId === null;
    return <><VoucherStep field={photoOf(step)!} deps={props.deps} shot={shot} reading={busy} scanning={state.reading === 'reading'} /><StepError text={state.errors[step.key]} /></>;
  }
  if (step.look === 'card') return <CardStep {...props} />;
  if (step.look === 'target') return <TargetStep step={step} session={session} state={state} />;
  if (step.look === 'gauge') return <GaugeStep {...props} />;
  return <FieldStep {...props} field={step.fields[0]!} />;
}

/** The lists of the company just picked are on their way, or did not come. */
function ListsComing(props: { failed: boolean; onRetry: () => void }) {
  const colors = useColores();
  if (props.failed) return <><Hint>No pudimos traer las opciones. Revisa tu señal.</Hint><TextLink testID="btn-reintentar-opciones" label="Intentar de nuevo" onPress={props.onRetry} /></>;
  return <View testID="cargando-opciones" className="items-center gap-3 py-10"><ActivityIndicator size="large" color={colors.primary} /><Hint>Buscando las opciones…</Hint></View>;
}

function FieldStep(props: BodyProps & { field: FormField }) {
  const { field, step, session, state, recents } = props;
  const value = state.values[field.name];
  const error = <StepError text={state.errors[field.name]} />;
  switch (field.kind) {
    case 'choice': return <><OptionList field={field} step={step} value={value} recents={recents} onPick={(picked) => session.answer(step, { [field.name]: picked })} />{error}</>;
    case 'photo': return <><PhotosStep field={field} deps={props.deps} shots={state.shots[field.name] ?? []} />{error}</>;
    case 'date': return <StepDate field={field} value={value} onChange={(picked) => session.type({ [field.name]: picked })} />;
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
  const input = <BigInput testID={`campo-${field.name}`} value={value} placeholder={step.placeholder ?? (isNumber ? '0' : 'Escríbelo aquí')} unit={isNumber ? field.unit : undefined} keyboardType={isNumber ? 'decimal-pad' : 'default'} maxLength={isNumber ? undefined : field.maxLength} autoCapitalize={isNumber || long ? 'sentences' : 'characters'} multiline={long} onChange={typed} />;
  const answers = <QuickAnswers options={[...new Set([...props.recents, ...(step.quick ?? [])])]} value={value} onPick={(text) => session.answer(step, { [field.name]: text })} />;
  // A number is typed first; a word is mostly picked.
  return <>{isNumber ? <>{input}{answers}</> : <>{answers}{input}</>}<StepError text={state.errors[field.name]} /></>;
}
/** From here a text is a note, not a plate. */
const LONG_TEXT = 120;

/** What was used last first, with its line. */
function withRecents(options: readonly ChoiceOption[], recents: readonly string[]): ChoiceOption[] {
  const last = options.find((option) => option.value === recents[0]);
  return last ? [last, ...options.filter((option) => option !== last)] : [...options];
}

function OptionList(props: { field: ChoiceField; step: FormStep; value: unknown; recents: readonly string[]; search?: string; onPick: (value: string) => void }) {
  const { field, step } = props;
  const [query, setQuery] = useState('');
  const dated = showsDates(field.options);
  const ordered = withRecents(dated ? newestFirst(field.options) : field.options, props.recents);
  const shown = filterChoiceOptions(ordered, query);
  const searches = props.search !== undefined || field.options.length >= SEARCHABLE_FROM;
  if (!field.options.length) return <Hint>No hay opciones para elegir.</Hint>;
  return (
    <>
      {searches ? <SearchBox value={query} placeholder={props.search ?? 'Buscar'} onChange={setQuery} /> : null}
      {shown.map((option) => {
        const words = step.options?.[option.value];
        const icon = words?.icon ?? step.icon;
        const recent = option.value === props.recents[0] && step.recent;
        const lines = [option.sub ?? words?.sub, recent || undefined].filter((line): line is string => Boolean(line));
        const lead = option.level !== undefined ? <TankLevel level={option.level} color={option.color} /> : option.thumb ? <Image source={{ uri: option.thumb }} style={{ width: 52, height: 52, borderRadius: 18 }} /> : icon === 'owner' ? <IconSquare initials={option.label} /> : <IconSquare icon={optionIcon(icon)} />;
        return <BigOption key={option.value} testID={`opcion-${field.name}-${option.value}`} title={option.label} lines={lines} dates={dated ? optionDatesLine(option) : undefined} lead={lead} picked={props.value === option.value} disabled={option.disabled} onPress={() => props.onPick(option.value)} />;
      })}
      {shown.length ? null : <Hint>{`No hay ninguno con «${query}»`}</Hint>}
    </>
  );
}

/** A photo and the number it shows: proposed when it was read, and always to write over. */
function GaugeStep({ step, session, state, deps }: BodyProps) {
  const colors = useColores();
  const photo = photoOf(step)!;
  const level = step.fields.find((field): field is NumberField => field.kind === 'number');
  const photos = useStepPhotos(photo, deps);
  const shots = state.shots[photo.name] ?? [];
  const reading = state.reading === 'reading';
  const error = <StepError text={state.errors[photo.name] ?? (level ? state.errors[level.name] : undefined) ?? photos.problem} />;
  const value = level ? state.values[level.name] : undefined;
  const move = (delta: number) => level && session.type({ [level.name]: centimetersStep(value, delta, level) });
  // Nothing was read: the number is what comes next, with the photo in sight.
  const input = useRef<TextInput>(null);
  const asked = useRef(false);
  const blank = isBlankAnswer(value);
  useEffect(() => {
    if (asked.current && state.reading === null && blank) input.current?.focus();
    asked.current = state.reading === 'waiting' || state.reading === 'reading';
  }, [state.reading, blank]);
  if (!shots.length) return <><SnapButton field={photo} photos={photos} />{error}{photos.camera}</>;
  const round = 'h-[76px] w-[76px] items-center justify-center rounded-full bg-surface';
  return (
    <>
      <BigPhoto uri={shots[0]!.uri} scanning={reading} label="Foto de la wincha" onRemove={() => session.removeShot(photo.name, shots[0]!.key)} />
      {level ? (
        <>
          <View className="flex-row items-center justify-between px-1 pt-1">
            <Pressable testID="btn-menos" accessibilityRole="button" accessibilityLabel="Bajar un centímetro" onPress={() => move(-1)} className={round}><Minus size={32} color={colors['on-surface']} /></Pressable>
            <View className="min-w-0 flex-1 flex-row items-center justify-center gap-1.5">
              <OwnedTextInput inputRef={input} testID={`campo-${level.name}`} accessibilityLabel="Nivel en centímetros" selectTextOnFocus value={String(value ?? '')} onChangeText={(text) => session.type({ [level.name]: text === '' ? undefined : text })} placeholder="0" placeholderTextColor={colors.outline} keyboardType="decimal-pad" maxLength={6} maxFontSizeMultiplier={1.2} className="min-w-[96px] text-center text-[56px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'], padding: 0 }} />
              <Text maxFontSizeMultiplier={1.3} className="text-[22px] font-bold text-on-surface-variant">{level.unit ?? ''}</Text>
            </View>
            <Pressable testID="btn-mas" accessibilityRole="button" accessibilityLabel="Subir un centímetro" onPress={() => move(1)} className={round}><Plus size={32} color={colors['on-surface']} /></Pressable>
          </View>
          <Hint>{state.reading === 'read' ? 'Si no es ese número, tócalo y escribe el correcto' : 'Toca el número y escribe lo que marca'}</Hint>
        </>
      ) : null}
      {shots.length > 1 ? <Hint>{`${shots.length} fotos de la wincha`}</Hint> : null}
      {!reading && shots.length < photo.max ? <TextLink testID={`campo-${photo.name}`} label="Agregar otra foto" onPress={photos.shoot} /> : null}
      {error}
      {photos.camera}
    </>
  );
}

const CARD_PLACEHOLDERS: Readonly<Record<string, string>> = { monto: '0.00', metodo: 'Yape, transferencia…', referencia: 'Escríbelo si lo tienes' };
const CARD_LABELS: Readonly<Record<string, string>> = { monto: 'Monto', metodo: 'Cómo pagó' };

/** What the voucher says, each line a field: what was not read is marked. */
function CardStep({ step, session, state }: BodyProps) {
  const colors = useColores();
  const voucher = session.steps.find((one) => one.look === 'voucher');
  const shot = voucher && state.shots[voucher.key]?.[0];
  return (
    <>
      {voucher && shot ? (
        <View className="flex-row items-center gap-3.5 px-1.5">
          {shot.mime.startsWith('image/') ? <Image accessibilityLabel="Voucher" source={{ uri: shot.uri }} style={{ width: 72, height: 72, borderRadius: 20 }} /> : <View className="h-[72px] w-[72px] items-center justify-center rounded-[20px] bg-surface"><FileText size={30} color={colors['on-surface']} /></View>}
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{shot.name ?? 'Foto del voucher'}</Text>
            <Pressable testID="btn-cambiar-voucher" accessibilityRole="button" onPress={() => session.open(voucher.key)} className="min-h-[48px] justify-center self-start"><Text className="text-[16px] font-bold text-primary">Cambiar voucher</Text></Pressable>
          </View>
        </View>
      ) : null}
      <View className="overflow-hidden rounded-[26px] bg-surface">
        {step.fields.map((field, index) => {
          const missed = state.missed.includes(field.name);
          const label = CARD_LABELS[field.name] ?? field.label;
          const value = state.values[field.name];
          return (
            <View key={field.name} className={`min-h-[78px] justify-center px-[18px] py-2 ${index ? 'border-t border-outline/15' : ''}`}>
              <Text className={`text-[15px] ${missed ? 'font-bold text-warning' : 'text-on-surface-variant'}`}>{cardLabel(label, field.name, state)}</Text>
              {field.kind === 'date' ? <StepDate field={field} value={value} plain onChange={(picked) => session.type({ [field.name]: picked })} /> : (
                <View className="flex-row items-center gap-2">
                  {field.kind === 'number' ? <Text className="text-[25px] font-extrabold text-on-surface">S/</Text> : null}
                  <OwnedTextInput testID={`campo-${field.name}`} accessibilityLabel={label} selectTextOnFocus={field.kind === 'number'} value={String(value ?? '')} onChangeText={(text) => session.type({ [field.name]: text === '' ? undefined : text })} placeholder={CARD_PLACEHOLDERS[field.name] ?? 'Escríbelo aquí'} placeholderTextColor={colors['on-surface-variant']} keyboardType={field.kind === 'number' ? 'decimal-pad' : 'default'} maxLength={field.kind === 'text' ? field.maxLength : undefined} className={`min-h-[44px] flex-1 text-on-surface ${field.kind === 'number' ? 'text-[25px] font-extrabold' : 'text-[19px] font-semibold'}`} style={{ paddingVertical: 4 }} />
                  <Pencil size={20} color={colors['on-surface-variant']} />
                </View>
              )}
              <StepError text={state.errors[field.name]} />
            </View>
          );
        })}
      </View>
      <Hint>{state.reading === 'read' ? 'Toca cualquier dato para corregirlo' : 'Copia los datos de tu voucher'}</Hint>
    </>
  );
}

/** A service or a project, one list at a time; with only one of them there is nothing to choose between. */
function TargetStep({ step, session, state }: Pick<BodyProps, 'step' | 'session' | 'state'>) {
  const colors = useColores();
  const lists = step.fields.filter((field): field is ChoiceField => field.kind === 'choice');
  const [tab, setTab] = useState(() => lists.find((field) => !isBlankAnswer(state.values[field.name]))?.name ?? lists[0]?.name);
  const field = lists.find((one) => one.name === tab) ?? lists[0];
  if (!field) return null;
  return (
    <>
      {lists.length > 1 ? (
        <View accessibilityRole="tablist" className="flex-row gap-2.5">
          {lists.map((one) => {
            const on = one === field;
            const Icon = one.name === 'proyectoId' ? Building2 : HardHat;
            return (
              <Pressable key={one.name} testID={`lista-${one.name}`} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setTab(one.name)} className={`min-h-[72px] flex-1 flex-row items-center justify-center gap-2.5 rounded-[26px] px-2 ${on ? 'bg-burbuja-propia' : 'bg-surface'}`}>
                <Icon size={26} color={colors[on ? 'on-burbuja-propia' : 'on-surface']} />
                <Text className={`flex-shrink text-[18px] font-extrabold ${on ? 'text-on-burbuja-propia' : 'text-on-surface'}`}>{one.label}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      <OptionList key={field.name} field={field} step={step} value={state.values[field.name]} recents={[]} search={field.name === 'proyectoId' ? 'Buscar proyecto' : 'Buscar servicio o cliente'} onPick={(picked) => session.answer(step, { [field.name]: picked })} />
      <StepError text={state.errors[field.name] ?? state.errors[step.key]} />
    </>
  );
}
