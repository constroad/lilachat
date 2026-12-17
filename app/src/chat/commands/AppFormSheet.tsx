import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { CheckCheck, Clock, Sparkles, X } from 'lucide-react-native';
import { cameraFirstFieldOf, CHECK_ALL_LABEL, checkAllValues, EXAMPLE_LABEL, exampleValues, chipsFor, roleCardsOf, evidenceLine, filledRemarks, formFields, formRows, groupedBySection, isDesignedForm, liveSelfieFieldOf, numberedStepsOf, signerFieldOf, signingStepOf, submitLabelOf, visibleFields, type EphemeralAnswer, type FormField, type FormSubmit, type FormSubmitOutcome, type FormValues, type GeoPoint, type PreviewReply, type WorkMapStreet } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { AppLogo } from '../../spaces/apps/AppLogo';
import { Modal } from '../../ui/Modal';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { CheckField, ChoiceField, FormStyleContext, LocationField, PhotoField, TypedField, type PhotoUpload } from './AppFormFields';
import { FoldedSection } from './FoldedSection';
import { RoleCardsView, SampleRowsView, TextChipsField } from './CompactFields';
import { FormContextCard, FormSheetHeader } from './FormHeader';
import { DateField } from './DateField';
import { FormSummary } from './FormSummary';
import { ListField } from './ListField';
import { splitFor } from '@lilachat/shared';
import { PhotoListField } from './PhotoListField';
import type { SelfieHandle } from '../camara/SelfieRing';
import { LiveSigningField } from './LiveSigningField';
import { SignerCard, SignerPicker, SigningChips } from './SignerPicker';
import type { PlaceLookup } from './usePlaceName';
import { useLiveSigning } from './useLiveSigning';
import { useUploadsInTurn } from './useUploadsInTurn';
import { useFormLive } from './useFormLive';
import { useConditionsAutofill, type ConditionsLookup } from './useConditionsAutofill';
import { useAppFormState } from './useAppFormState';
import { useFieldAutofill } from './useFieldAutofill';
import { GpsReadingField, WorkStreetField } from './WorkPlaceFields';
import { isRichChoice, MultiField, PictureChoiceField, RichChoiceField } from './RichChoiceFields';
import { Alert } from '../../ui/ask/alert';

const SHEET_PADDING = 16;
/** A sheet on a tablet or a turned phone stays the width of a phone. */
const SHEET_MAX_WIDTH = 560;
/** A compact report section on a tablet: the 640 pt panel of design imp-03. */
const COMPACT_SHEET_MAX_WIDTH = 640;
const MAX_SCREEN_SHARE = 0.92;
/** The two steps of a signing, as design e-32 writes them. */
const LIVE_CHOICE_KICKER = '1 · Qué marcas';
const LIVE_PHOTO_KICKER = '2 · Tu foto y tu ubicación';
/** Photos taken in a row go up one by one: what is sent carries them all. */
const UPLOADING_PHOTOS = 'Subiendo las fotos…';
const LIVE_FOOTER = 'Al tocar se toma la foto con la hora y el lugar, y se envía.';
/** Room above a field the sheet scrolls to, so its title shows too. */
const REVEAL_MARGIN = 12;
/** The side padding a folded section adds around its fields (`px-4`). */
const SECTION_PADDING = 16;
/** Where the fields inside a header write their offsets: relative to the header, so the sheet must not read them. */
const INSIDE_SECTION = { current: {} as Record<string, number> };
/** Between the two fields of a row. */
const ROW_GAP = 12;
/** Built once: Hermes builds a new formatter for every date string with options. */
const TODAY = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false });

type SheetProps = { /** A report's photo: the form starts at the camera when that is all it still needs. */ cameraFirst?: boolean; answer: EphemeralAnswer; /** What a refused send had: «Corregir». */ initial?: FormValues; personName?: string; /** «#flujo-caja»: the channel it was opened in. */ where?: string; onSubmit: (values: FormValues) => Promise<FormSubmitOutcome>; onUpload: PhotoUpload; /** The address under a signing's camera. */ onPlace?: PlaceLookup; onClose: () => void; /** `x-refresh`: the app sends the form again for the new draft. */ onRefresh?: (draft: FormValues) => Promise<void>; /** `x-preview`: the app's summary of the draft. */ onPreview?: (draft: FormValues) => Promise<PreviewReply>; /** The service's work-map streets for a `work-street` field; `null` while they load. */ workStreets?: readonly WorkMapStreet[] | null; /** A report's shift, weather and street, filled on opening (José 12/11). */ onConditions?: ConditionsLookup; /** A line over the fields: the GPS of a report's photo (José 19/11). */ status?: ReactNode };

/** The keyboard's height: the sheet rises above it and shrinks to fit (José, 23/10: he typed the code without seeing it). */
function useKeyboardHeight() {
  const [keyboard, setKeyboard] = useState(0);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setKeyboard(event.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return keyboard;
}

/** After a refusal the sheet goes to the first field with an error (E2E 28/10), at `y` in the scroll. */
function revealField(scroll: RefObject<ScrollView | null>, y: number | undefined, keyboardUp: boolean) {
  if (y === undefined) return;
  const reveal = () => scroll.current?.scrollTo({ y: Math.max(0, y - REVEAL_MARGIN), animated: true });
  if (!keyboardUp) return reveal();
  // With the keyboard up, the scroll goes back to the focused input (E2E 28/10: «Fecha»'s error stayed out of sight):
  // close it first, and go once the sheet has its height back.
  const hidden = Keyboard.addListener('keyboardDidHide', () => {
    hidden.remove();
    requestAnimationFrame(reveal);
  });
  Keyboard.dismiss();
}

/** Something the person wrote, beyond what came prefilled and the place read by itself. */
function typedSomething(fields: readonly FormField[], values: FormValues, prefilled: FormValues): boolean {
  return Object.entries(values).some(([name, value]) => value !== undefined && value !== prefilled[name] && fields.find((field) => field.name === name)?.kind !== 'location');
}

/**
 * An app's form as a sheet (R160, design e-28): the fields its schema says,
 * the moment and who is registering when it carries a location or a photo, and
 * the app's button («Marcar ingreso», 72 pt: it is used standing, in the
 * plant). What is missing is said field by field before it leaves; Android's
 * back on a filled form asks before throwing it away.
 */
export function AppFormSheet(props: SheetProps) {
  const margins = useMargenes();
  const { width, height } = useWindowDimensions();
  const form = props.answer.response!.form!;
  const fields = useMemo(() => formFields(form), [form]);
  const keyboard = useKeyboardHeight();
  // A form with a location and a photo is a signing (pending 94): live selfie, place of now, one tap.
  const live = useMemo(() => liveSelfieFieldOf(fields), [fields]);
  const signer = useMemo(() => signerFieldOf(fields), [fields]);
  const locationName = fields.find((field) => field.kind === 'location')?.name;
  const selfie = useRef<SelfieHandle>(null);
  const signing = useLiveSigning({ live, locationName, selfie, upload: props.onUpload });
  const uploads = useUploadsInTurn(props.onUpload);
  // Where each field sits in the scroll, to reach the first one with an error.
  const scroll = useRef<ScrollView>(null);
  const positions = useRef<Record<string, number>>({});
  const state = useAppFormState({ fields, refused: props.answer.errors, initial: props.initial, signing, onSubmit: props.onSubmit, reveal: (name) => revealField(scroll, positions.current[name], keyboard > 0) });
  // Decided once: taking the photo out again must not open the camera again.
  const [cameraField] = useState(() => (props.cameraFirst && !live ? cameraFirstFieldOf(visibleFields(fields, state.values), state.values) : null));
  const formLive = useFormLive({ fields, values: state.values, preview: form.preview, onRefresh: props.onRefresh, onPreview: props.onPreview });
  // A compact report section (design imp-01/03): 44 pt fields, the trays as rows, a 52 pt button.
  const compact = form.compact === true;
  const sheetWidth = Math.min(width, compact ? COMPACT_SHEET_MAX_WIDTH : SHEET_MAX_WIDTH);
  const place = useFieldAutofill({ fields, values: state.values, fill: state.fill, streets: props.workStreets ?? null });
  useConditionsAutofill({ fields, values: state.values, fill: state.fill, ask: props.onConditions });
  // Sent and answered later (consensus 24/10): «Enviando…» until the answer closes it or the errors come back here.
  const waiting = props.answer.waiting === true;
  const evidence = evidenceLine(fields);
  // Without it Android hands the keyboard to the chat's composer, hidden behind, and it covered the next section opened (E2E 17/12).
  const leave = () => {
    Keyboard.dismiss();
    props.onClose();
  };
  const close = () => {
    Keyboard.dismiss();
    if (!typedSomething(fields, state.values, state.prefilled)) return leave();
    Alert.alert('¿Descartar el formulario?', 'Lo que llenaste no se envía.', [{ text: 'Seguir llenando', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: leave }]);
  };
  // José 06/11: the name first, like Portal; until then only the place keeps reading, and the camera stays off.
  const step = signingStepOf(fields, state.values);
  // The three `gps` numbers are one block, drawn where the latitude goes.
  const shown = visibleFields(fields, state.values).filter((field) => field.name !== signer?.name && (step === 'sign' || field.kind === 'location') && !(field.kind === 'number' && field.gps && field.gps !== 'lat'));
  // A form that splits an amount wears design gst-02 from its first step, even while its partidas are hidden.
  const designed = isDesignedForm(fields);
  const steps = numberedStepsOf(fields, shown);
  // The summary's remarks under their fields; the person's own errors win.
  const trays = compact ? shown.filter((field) => field.sample !== undefined) : [];
  const untrayed = trays.length ? shown.filter((field) => field.sample === undefined) : shown;
  // José 20/11 (design imp-04): a compact section's roles are cards, one open at a time.
  const roleCards = compact ? roleCardsOf(untrayed, state.values) : [];
  const plain = roleCards.length ? untrayed.filter((field) => !field.section) : untrayed;
  const slot: SlotContext = { compact, place, workStreets: props.workStreets ?? null, cameraField, onCameraDismissed: props.onClose, fields, onPlace: props.onPlace, values: state.values, errors: { ...filledRemarks(formLive.summary.errors, fields, state.values), ...state.errors }, live, locationName, selfie, upload: uploads.upload, set: state.set, setList: state.setList, width: sheetWidth, positions, designed, steps };
  const label = waiting ? 'Enviando…' : state.sending ? signing.phaseLabel : uploads.uploading ? UPLOADING_PHOTOS : submitLabelOf(form, fields, state.values);
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <Pressable className="flex-1 bg-black/40" onPress={close} accessibilityLabel="Cerrar" />
      <KeyboardAvoidingView behavior="padding" className="self-center" style={{ width: sheetWidth }}>
        {/* The sheet caps its height and the fields scroll inside it: the button stays in sight (José, 23/10: a long form hid «Marcar»). */}
        <View testID={`formulario-${form.id}`} className="rounded-t-3xl bg-surface" style={{ maxHeight: (height - keyboard) * MAX_SCREEN_SHARE, paddingBottom: keyboard ? 8 : margins.pie + 8 }}>
          <View className="mt-3 h-1.5 w-11 self-center rounded-full bg-outline/30" />
          {designed ? <FormSheetHeader title={form.title} appName={props.answer.appName} avatarUrl={props.answer.avatarUrl} where={props.where} personName={props.personName} onClose={close} /> : <SheetHeader answer={props.answer} onClose={close} />}
          <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={{ flexShrink: 1 }} contentContainerStyle={{ padding: SHEET_PADDING, gap: 14 }}>
            {designed && props.answer.context ? <FormContextCard context={props.answer.context} /> : null}
            <FormIntro answer={props.answer} clock={Boolean(evidence) && !live} personName={props.personName} />
            {props.status}
            {form.example ? <ExampleButton onPress={() => state.fill(exampleValues(fields, state.values, form.example ?? {}))} /> : null}
            {form.checkAll ? <CheckAllButton onPress={() => state.fill(checkAllValues(fields, state.values))} /> : null}
            {signer && step === 'who' ? <SignerPicker field={signer} onPick={state.set(signer.name)} /> : null}
            {signer && step === 'sign' ? <SignerCard field={signer} value={state.values[signer.name]} error={slot.errors[signer.name]} onChange={() => state.set(signer.name)('')} /> : null}
            {roleCards.length ? <RoleCardsView cards={roleCards} errors={slot.errors} onPosition={(y) => roleCards.forEach((card) => card.fields.forEach((field) => (positions.current[field.name] = y)))} renderFields={(roleFields) => <FieldRows fields={roleFields} context={{ ...slot, quiet: true, positions: INSIDE_SECTION, width: slot.width - SECTION_PADDING * 2 }} />} /> : null}
            {/* The fields under a header fold (agentes 13/11); the rest are drawn as they come. */}
            {groupedBySection(plain).map((block) =>
              block.kind === 'section' ? (
                <FoldedSection key={`${block.label}-${block.fields[0]!.name}`} label={block.label} collapsed={block.collapsed} fields={block.fields} values={state.values} errors={slot.errors} designed={designed} onPosition={(y) => block.fields.forEach((field) => (positions.current[field.name] = y))}>
                  {/* Inside a header the fields' own offsets are the header's: the header's one is what the sheet scrolls to. */}
                  <FieldRows fields={block.fields} context={{ ...slot, positions: INSIDE_SECTION, width: slot.width - SECTION_PADDING * 2 }} />
                </FoldedSection>
              ) : (
                <FieldRows key={block.fields[0]!.name} fields={block.fields} context={slot} />
              )
            )}
            {trays.length ? <SampleRowsView fields={trays} values={state.values} errors={slot.errors} set={state.set} width={sheetWidth - SHEET_PADDING * 2} /> : null}
          </ScrollView>
          {step === 'sign' ? <SheetFooter tall={!compact} summary={formLive.summary.blocks} message={state.message} busy={state.sending || waiting || uploads.uploading > 0} refreshing={formLive.refreshing} label={label} others={form.submits?.slice(1) ?? []} note={evidence ? (live ? LIVE_FOOTER : evidence) : ''} onSend={(action) => void state.send(action ?? form.submits?.[0])} /> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Two short fields share a row (José, 28/10: a field per row made the forms a sheet). */
function FieldRows(props: { fields: readonly FormField[]; context: SlotContext }) {
  const { context } = props;
  return (
    <>
      {formRows(props.fields).map((row) =>
        row.length === 2 ? (
          <View key={row[0]!.name} onLayout={(event) => row.forEach((field) => (context.positions.current[field.name] = event.nativeEvent.layout.y))} className="flex-row items-start" style={{ gap: ROW_GAP }}>
            {row.map((field) => <FieldSlot key={field.name} field={field} half context={context} />)}
          </View>
        ) : (
          <FieldSlot key={row[0]!.name} field={row[0]!} half={false} context={context} />
        )
      )}
    </>
  );
}

/** «Marcar todo» (`x-check-all`, the checklist of a control de pista): one tap answers every choice with its first option. */
/** «Completar datos de ejemplo» (José 19/11): fills only the empty fields; nothing is saved until «Guardar». */
function ExampleButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="datos-de-ejemplo" onPress={onPress} className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10">
      <Sparkles size={18} color={colors.primary} />
      <Text className="text-[15px] font-semibold text-primary">{EXAMPLE_LABEL}</Text>
    </Pressable>
  );
}

function CheckAllButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="marcar-todo" onPress={onPress} className="min-h-[48px] flex-row items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10">
      <CheckCheck size={18} color={colors.primary} />
      <Text className="text-[15px] font-semibold text-primary">{CHECK_ALL_LABEL}</Text>
    </Pressable>
  );
}

/** The app, the form's title and today, with the close. */
function SheetHeader(props: { answer: EphemeralAnswer; onClose: () => void }) {
  const colors = useColores();
  const { answer } = props;
  const today = TODAY.format(new Date());
  return (
    <View className="flex-row items-center gap-3 border-b border-outline/10 px-4 pb-3 pt-3">
      {answer.avatarUrl ? <AppLogo avatarUrl={answer.avatarUrl} size={40} /> : <Avatar nombre={answer.appName} tamano={40} bot />}
      <View className="min-w-0 flex-1">
        <Text className="text-[18px] font-bold text-on-surface" numberOfLines={2}>{answer.response?.form?.title}</Text>
        <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{`${answer.appName} · hoy, ${today}`}</Text>
      </View>
      <Pressable testID="btn-cerrar-formulario" accessibilityLabel="Cerrar" onPress={props.onClose} hitSlop={8} className="h-11 w-11 items-center justify-center">
        <X size={22} color={colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

/** Above the fields: the app's line and the clock of a registration. */
function FormIntro(props: { answer: EphemeralAnswer; clock: boolean; personName?: string }) {
  const { answer } = props;
  const colors = useColores();
  return (
    <>
      {answer.response?.text ? <Text testID="formulario-texto" className="rounded-xl bg-primary/10 px-3 py-2.5 text-[15px] text-on-surface">{answer.response.text}</Text> : null}
      {answer.response?.form?.intro ? <Text className="text-[15px] text-on-surface-variant">{answer.response.form.intro}</Text> : null}
      {props.clock ? (
        // Audit 12/11: a bare «17:41» in a box read as a field to fill; it is the hour this is registered at.
        <View testID="formulario-hora" className="flex-row items-center justify-between gap-3 rounded-xl bg-primary/5 px-3 py-2">
          <View className="flex-row items-center gap-2">
            <Clock size={18} color={colors.primary} />
            <Text className="text-[13px] text-on-surface-variant">Se registra a las</Text>
            <Text className="text-[20px] font-bold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{CLOCK.format(new Date())}</Text>
          </View>
          {props.personName ? <Text className="flex-shrink text-[14px] text-on-surface-variant" numberOfLines={1}>{props.personName}</Text> : null}
        </View>
      ) : null}
    </>
  );
}

/** By the button, never at the end of the scroll: a refusal there looked like a dead button (E2E 24/10). */
function SheetFooter(props: { /** 72 pt for a signing used standing; 52 pt in a compact report section (design imp-01). */ tall: boolean; summary: PreviewReply['blocks']; message: string; busy: boolean; refreshing: boolean; label: string; /** The buttons after the first (agentes 13/11: «Guardar borrador»). */ others: readonly FormSubmit[]; note: string; onSend: (action?: FormSubmit) => void }) {
  const colors = useColores();
  return (
    <View className="px-4">
      {/* By the button too (Andrea 12/11): at the top it was out of sight while picking the partida. */}
      {props.refreshing ? <Text testID="formulario-actualizando" accessibilityLiveRegion="polite" className="pb-2 pt-1 text-center text-[14px] text-on-surface-variant">Actualizando las opciones…</Text> : null}
      {props.summary.length ? <FormSummary blocks={props.summary} /> : null}
      {props.message ? <Text testID="formulario-error" accessibilityRole="alert" className="mb-2 pt-2 text-[14px] text-error">{props.message}</Text> : null}
      <Pressable testID="btn-enviar-formulario" disabled={props.busy} onPress={() => props.onSend()} className={`${props.tall ? 'h-[72px] rounded-2xl' : 'h-[52px] rounded-xl'} flex-row items-center justify-center gap-2 bg-primary ${props.busy ? 'opacity-60' : ''}`}>
        {props.busy ? <ActivityIndicator color={colors['on-primary']} /> : null}
        <Text className={`${props.tall ? 'text-[18px]' : 'text-[16px]'} font-bold text-on-primary`}>{props.label}</Text>
      </Pressable>
      {props.others.map((other) => (
        <Pressable key={other.id} testID={`btn-enviar-formulario-${other.id}`} accessibilityRole="button" disabled={props.busy} onPress={() => props.onSend(other)} className={`mt-1 min-h-[48px] items-center justify-center rounded-xl ${props.busy ? 'opacity-50' : ''}`}>
          <Text className="text-[15px] font-semibold text-primary">{other.label}</Text>
        </Pressable>
      ))}
      {props.note ? <Text className="mt-2 text-center text-[13px] text-on-surface-variant">{props.note}</Text> : null}
    </View>
  );
}

/** What every field of the sheet draws from. */
type SlotContext = {
  /** A compact report section (design imp-01): 44 pt fields. */
  compact: boolean;
  fields: readonly FormField[];
  onPlace?: PlaceLookup;
  cameraField: string | null;
  onCameraDismissed: () => void;
  values: FormValues;
  errors: Record<string, string>;
  live: Pick<FormField, 'name'> | null;
  locationName?: string;
  selfie: RefObject<SelfieHandle | null>;
  upload: PhotoUpload;
  set: (name: string) => (value: unknown) => void;
  setList: (name: string) => (items: FormValues[], changed: string) => void;
  width: number;
  positions: MutableRefObject<Record<string, number>>;
  place: ReturnType<typeof useFieldAutofill>;
  workStreets: readonly WorkMapStreet[] | null;
  /** A form that splits an amount, and the step number of each of its steps (design gst-02). */
  designed: boolean;
  steps: Record<string, number>;
  /** The form says «opcional» once (role cards): no «· opcional» per field. */
  quiet?: boolean;
};

/** One field; in a row of two (`half`) its position is the row's, written by the row. */
function FieldSlot(props: { field: FormField; half: boolean; context: SlotContext }) {
  const { field, half } = props;
  const { values, errors, live, locationName, upload, width } = props.context;
  const chips = field.kind === 'choice' && chipsFor(props.context.fields, field);
  const place = placeSlot(field, props.context);
  if (place) return <View onLayout={(event) => (props.context.positions.current[field.name] = event.nativeEvent.layout.y)}>{place}</View>;
  if (live && field.name === live.name) {
    return <LiveSigningField selfie={props.context.selfie} testID={`campo-${field.name}`} label={LIVE_PHOTO_KICKER} onPlace={props.context.onPlace} width={width - SHEET_PADDING * 2} location={locationName ? ((values[locationName] as GeoPoint | undefined) ?? null) : null} error={errors[field.name] ?? (locationName ? errors[locationName] : undefined)} />;
  }
  return (
    <FormStyleContext.Provider value={{ designed: props.context.designed, step: props.context.steps[field.name], compact: props.context.compact, quiet: props.context.quiet }}>
    {/* In a signing the place shows inside the camera; its field keeps reading behind it. */}
    <View onLayout={half ? undefined : (event) => (props.context.positions.current[field.name] = event.nativeEvent.layout.y)} style={live && field.kind === 'location' ? { display: 'none' } : half ? { flex: 1, minWidth: 0 } : undefined}>
      {chips ? <Text className="mb-1.5 text-[11px] font-bold uppercase tracking-[1.5px] text-on-surface-variant">{LIVE_CHOICE_KICKER}</Text> : null}
      {chips ? (
        <SigningChips field={field} value={values[field.name]} error={errors[field.name]} onChange={props.context.set(field.name)} />
      ) : field.kind === 'list' ? (
        <ListField
          field={field}
          value={values[field.name]}
          errors={errors}
          onChange={props.context.setList(field.name)}
          split={splitFor(props.context.fields, values, field.name)}
          renderField={(child, value, error, onChange, key, halfCell) => <Field key={key} field={child} value={value} error={error} onChange={onChange} upload={upload} width={width - SHEET_PADDING * 4} half={halfCell} />}
        />
      ) : (
        <Field field={field} value={values[field.name]} error={errors[field.name]} onChange={props.context.set(field.name)} upload={upload} width={width - SHEET_PADDING * 2} half={half} opensCamera={props.context.cameraField === field.name} onCameraDismissed={props.context.onCameraDismissed} />
      )}
    </View>
    </FormStyleContext.Provider>
  );
}

/** The fields the reading fills (CON-CAP): the point's place and the work map's street. */
function placeSlot(field: FormField, context: SlotContext) {
  const { place, values, errors } = context;
  if (field.kind === 'number' && field.gps === 'lat') {
    const group = place.group;
    const error = group ? errors[group.lat] ?? errors[group.lng] ?? (group.precision ? errors[group.precision] : undefined) : undefined;
    return <GpsReadingField reading={place.reading} state={place.state} error={error} onTake={place.take} />;
  }
  if (field.kind === 'text' && field.street) return <WorkStreetField field={field} value={values[field.name]} error={errors[field.name]} onChange={context.set(field.name)} streets={context.workStreets} reading={place.reading} />;
  return null;
}

type ValueProps = { value: unknown; error?: string; onChange: (value: unknown) => void };

/** A choice by its look: picture cards (`x-cards`), the rich list with thumbnails, or the plain one. */
function choiceFieldOf(field: Extract<FormField, { kind: 'choice' }>, rest: ValueProps, half?: boolean) {
  if (field.cards) return <PictureChoiceField field={field} {...rest} />;
  return isRichChoice(field) ? <RichChoiceField field={field} {...rest} /> : <ChoiceField field={field} {...rest} compact={half} />;
}

function Field(props: { field: Exclude<FormField, { kind: 'list' }>; value: unknown; error?: string; onChange: (value: unknown) => void; upload: PhotoUpload; width: number; half?: boolean; opensCamera?: boolean; onCameraDismissed?: () => void }) {
  const { field, upload, width, half, opensCamera, onCameraDismissed, ...rest } = props;
  switch (field.kind) {
    case 'choice': return choiceFieldOf(field, rest, half);
    case 'multi': return <MultiField field={field} {...rest} />;
    case 'check': return <CheckField field={field} {...rest} />;
    case 'date': return <DateField field={field} {...rest} compact={half} />;
    case 'location': return <LocationField field={field} {...rest} width={width} />;
    case 'photo': return field.multiple ? <PhotoListField field={field} value={rest.value} error={rest.error} onChange={rest.onChange} upload={upload} /> : <PhotoField field={field} {...rest} upload={upload} opensCamera={opensCamera} onCameraDismissed={onCameraDismissed} />;
    case 'text': return field.chips ? <TextChipsField field={field} {...rest} /> : <TypedField field={field} {...rest} />;
    default: return <TypedField field={field} {...rest} />;
  }
}
