import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, Text, View } from 'react-native';
import { Camera, Check, ClipboardList, Image as ImageIcon, LayoutGrid, LocateFixed, type LucideIcon } from 'lucide-react-native';
import { geoPointOf, precisionLabel, type FormField, type GeoPoint, type FormPhotoStamp } from '@lilachat/shared';
import { useKeptPhotos } from './offline/keptPhotos';
import { pickFromGallery } from './galleryPick';
import { Segmentado } from '../../ui/Segmentado';
import { SearchableChoice } from './SearchableChoice';
import { useColores } from '../../ui/tema';
import { MapSnippet } from '../location/MapSnippet';
import { PlaceButton } from './PlaceButton';
import { useCurrentLocation } from '../location/useCurrentLocation';
import { CAMERA_DENIED, cameraAllowed, FormCamera, type CameraShot } from '../camara/FormCamera';
import { VisorDeFoto } from '../../ui/VisorDeFoto';
import { OwnedTextInput } from './steps/OwnedTextInput';

const MAP_HEIGHT = 120;
const SELFIE = 80;
/** Native and untouched: `uploadFormPhoto` makes it lighter once (Portal's standard, 28/10). */
/** The digits of a one-time code, spread like the six boxes of a sign-in. */
const CODE_LETTER_SPACING = 10;

export type PhotoUpload = (photo: { uri: string; mime: string }, stamp?: FormPhotoStamp) => Promise<{ ok: true; fileId: string } | { ok: false; message: string }>;
type FieldProps<K extends FormField['kind']> = { field: Extract<FormField, { kind: K }>; value: unknown; error?: string; onChange: (value: unknown) => void };

export function ErrorLine(props: { text?: string }) {
  return props.text ? <Text className="mt-1 text-[13px] text-error">{props.text}</Text> : null;
}

/**
 * How a form that splits an amount is drawn (design gst-02): `designed` for the whole form, and the `step`
 * number of the field that is one. Any other form keeps the plain look, and so does every other field.
 */
export type FormStyle = { designed: boolean; step?: number; /** A compact report section (design imp-01): 44 pt boxes instead of 48. */ compact?: boolean; /** No «· opcional» per field: the form says it once (role cards, José 20/11). */ quiet?: boolean };
export const FormStyleContext = createContext<FormStyle>({ designed: false });

export function Label(props: { field: FormField }) {
  const { designed, step, quiet } = useContext(FormStyleContext);
  const optional = props.field.required || quiet ? '' : <Text className="font-normal normal-case tracking-normal text-on-surface-variant"> · opcional</Text>;
  if (designed) {
    // The labels of a designed form are small capitals (design gst-02); a step also says its number.
    return (
      <Text testID={step !== undefined ? `paso-${props.field.name}` : undefined} className="mb-1.5 text-[11px] font-bold uppercase tracking-[1px] text-on-surface-variant">
        {step !== undefined ? `${step}. ` : ''}{props.field.label}{optional}
      </Text>
    );
  }
  return (
    <Text className="mb-1.5 text-[14px] font-semibold text-on-surface">
      {props.field.label}
      {optional}
    </Text>
  );
}

/** The picture of each big tile of a step (design gst-02: «Servicio», «Proyecto»); others go without. */
const TILE_ICONS: Record<string, LucideIcon> = { servicio: ClipboardList, proyecto: LayoutGrid };

/** A step with two or three options: big tiles, the picked one outlined and ticked (design gst-02). */
function StepTiles(props: { field: Extract<FormField, { kind: 'choice' }>; value: unknown; onChange: (value: unknown) => void }) {
  const colors = useColores();
  const { field } = props;
  return (
    <View accessibilityRole="radiogroup" className="flex-row gap-2">
      {field.options.map((option) => {
        const on = props.value === option.value;
        const Icon = TILE_ICONS[option.label.trim().toLowerCase()];
        const tint = on ? colors.primary : colors['on-surface-variant'];
        return (
          <Pressable key={option.value} testID={`opcion-${field.name}-${option.value}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => props.onChange(option.value)} className={`h-14 flex-1 flex-row items-center justify-center gap-2 rounded-xl px-3 ${on ? 'border-2 border-primary bg-primary/10' : 'border-[1.5px] border-outline/25'}`}>
            {Icon ? <Icon size={18} color={tint} /> : null}
            <Text className={`text-[15px] ${on ? 'font-extrabold text-primary' : 'font-bold text-on-surface-variant'}`}>{option.label}</Text>
            {on ? <Check size={16} color={tint} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A few short options as pills, the picked one filled and ticked (design gst-02: «Partes iguales», «Por porcentaje»). */
function OptionPills(props: { field: Extract<FormField, { kind: 'choice' }>; value: unknown; onChange: (value: unknown) => void }) {
  const colors = useColores();
  const { field } = props;
  return (
    <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
      {field.options.map((option) => {
        const on = props.value === option.value;
        return (
          <Pressable key={option.value} testID={`opcion-${field.name}-${option.value}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => props.onChange(option.value)} className={`min-h-[44px] flex-row items-center justify-center gap-1.5 rounded-full px-4 ${on ? 'bg-primary' : 'border border-outline/25'}`}>
            {on ? <Check size={14} color={colors['on-primary']} /> : null}
            <Text className={`text-[14px] ${on ? 'font-bold text-on-primary' : 'font-semibold text-on-surface-variant'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Up to four fixed choices side by side (design e-28), records and long lists in a dropdown; always with its title. */
export function ChoiceField({ field, value, error, onChange, compact }: FieldProps<'choice'> & { /** Half a row. */ compact?: boolean }) {
  const { designed, step } = useContext(FormStyleContext);
  return (
    <View>
      <Label field={field} />
      {field.options.length === 0 ? (
        <Text testID={`sin-opciones-${field.name}`} className="rounded-xl border border-dashed border-outline/30 px-3 py-3 text-[14px] text-on-surface-variant">No hay opciones para elegir</Text>
      ) : field.segmented && step !== undefined ? (
        <StepTiles field={field} value={value} onChange={onChange} />
      ) : field.searchable ? (
        <SearchableChoice field={field} value={value} onChange={onChange} compact={compact} />
      ) : field.columns === 2 && designed ? (
        <OptionPills field={field} value={value} onChange={onChange} />
      ) : field.columns === 2 ? (
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap justify-between gap-y-1.5">
          {field.options.map((option) => (
            <Pressable key={option.value} testID={`opcion-${field.name}-${option.value}`} accessibilityRole="radio" accessibilityState={{ checked: value === option.value }} onPress={() => onChange(option.value)} style={{ width: '49%' }} className={`min-h-[44px] items-center justify-center rounded-xl border px-2 ${value === option.value ? 'border-primary bg-primary' : 'border-outline/25'}`}>
              <Text className={`text-center text-[14px] font-semibold ${value === option.value ? 'text-on-primary' : 'text-on-surface-variant'}`}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : field.segmented ? (
        <Segmentado opciones={field.options.map((option) => ({ key: option.value, etiqueta: option.label, testID: `opcion-${field.name}-${option.value}` }))} valor={typeof value === 'string' ? value : ''} onCambiar={onChange} />
      ) : (
        <View className="gap-1.5">
          {field.options.map((option) => (
            <Pressable key={option.value} testID={`opcion-${field.name}-${option.value}`} accessibilityRole="radio" accessibilityState={{ checked: value === option.value }} onPress={() => onChange(option.value)} className={`min-h-[44px] justify-center rounded-xl border px-3 ${value === option.value ? 'border-primary bg-primary/[0.08]' : 'border-outline/20'}`}>
              <Text className="text-[15px] text-on-surface">{option.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {field.help ? <Text className="mt-1 text-[13px] text-on-surface-variant">{field.help}</Text> : null}
      <ErrorLine text={error} />
    </View>
  );
}

/** Text, or a number with its unit. Dates have their own picker: `DateField`. */
export function TypedField({ field, value, error, onChange }: FieldProps<'text' | 'number'>) {
  const multiline = field.kind === 'text' && field.multiline;
  /** A one-time code (connecting an account): big digits, the number pad and the SMS autofill. */
  const code = field.kind === 'text' ? field.digits : undefined;
  /** A PIN (Portal's employee PIN, agentes 24/10): hidden while typed, the number pad, never autofilled. */
  const secret = field.kind === 'text' && field.secret === true;
  /** An address (Portal 17/11, emails): the email keyboard, never capitalized nor corrected. */
  const email = field.kind === 'text' && field.email === true;
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  const { compact } = useContext(FormStyleContext);
  return (
    <View>
      <Label field={field} />
      <View className="flex-row items-center gap-2">
        <OwnedTextInput inset
          testID={`campo-${field.name}`}
          value={text}
          onChangeText={(next) => onChange(next === '' ? undefined : next)}
          multiline={multiline}
          maxLength={code ? code : field.kind === 'text' ? field.maxLength : undefined}
          keyboardType={code || secret || (field.kind === 'number' && field.integer) ? 'number-pad' : field.kind === 'number' ? 'decimal-pad' : email ? 'email-address' : 'default'}
          secureTextEntry={secret}
          textContentType={code ? 'oneTimeCode' : email ? 'emailAddress' : undefined}
          autoComplete={code ? 'sms-otp' : secret ? 'off' : email ? 'email' : undefined}
          {...(email ? { autoCapitalize: 'none' as const, autoCorrect: false } : {})}
          className={`${compact ? 'min-h-[44px]' : 'min-h-[48px]'} flex-1 rounded-xl border border-outline/25 bg-background px-3 text-on-surface ${code ? 'text-center text-[28px] font-bold' : 'text-[16px]'} ${multiline ? 'py-2' : ''}`}
          style={multiline ? { minHeight: 88, textAlignVertical: 'top' } : code ? { letterSpacing: CODE_LETTER_SPACING, fontVariant: ['tabular-nums'] } : undefined}
        />
        {field.kind === 'number' && field.unit ? <Text className="text-[15px] font-semibold text-on-surface-variant">{field.unit}</Text> : null}
      </View>
      {field.kind === 'text' && field.place ? <PlaceButton onPick={onChange} /> : null}
      {field.help ? <Text className="mt-1 text-[13px] text-on-surface-variant">{field.help}</Text> : null}
      <ErrorLine text={error} />
    </View>
  );
}

/** «Tu ubicación» with its precision on a small map; asked while the sheet is open, never in the background. */
export function LocationField({ field, error, onChange, width }: FieldProps<'location'> & { width: number }) {
  const colors = useColores();
  const { current, retry } = useCurrentLocation(true);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const point: GeoPoint | null = current.state === 'ready' ? geoPointOf({ latitude: current.location.lat, longitude: current.location.lng, accuracy: current.location.accuracy ?? 0 }) : null;
  useEffect(() => {
    onChangeRef.current(point ?? undefined);
  }, [point?.lat, point?.lng, point?.precision]);
  return (
    <View className="rounded-2xl border border-outline/15 p-3">
      <View className="mb-2 flex-row items-center justify-between gap-2">
        <Text className="text-[15px] font-semibold text-on-surface">{field.label}</Text>
        {point ? (
          <View testID={`precision-${field.name}`} className="flex-row items-center gap-1.5 rounded-full border border-en-linea/30 bg-en-linea/10 px-2.5 py-1">
            <View className="h-1.5 w-1.5 rounded-full bg-en-linea" />
            <Text className="text-[12px] font-semibold text-en-linea">{precisionLabel(point)}</Text>
          </View>
        ) : null}
      </View>
      {current.state === 'ready' ? (
        <View className="overflow-hidden rounded-xl">
          <MapSnippet location={current.location} width={width - 24} height={MAP_HEIGHT} testID={`mapa-${field.name}`} />
        </View>
      ) : (
        <View className="items-center gap-2 rounded-xl bg-surface-variant px-4 py-5">
          {current.state === 'locating' ? <ActivityIndicator color={colors.primary} /> : <LocateFixed size={20} color={colors['on-surface-variant']} />}
          <Text className="text-center text-[14px] text-on-surface">{current.state === 'locating' ? 'Buscando tu ubicación…' : current.state === 'denied' ? 'Permite la ubicación para registrar.' : 'No se pudo leer tu ubicación.'}</Text>
          {current.state === 'denied' ? (
            <Pressable onPress={() => void Linking.openSettings()} className="h-10 justify-center rounded-full bg-primary px-5"><Text className="text-[13px] font-semibold text-on-primary">Abrir ajustes</Text></Pressable>
          ) : current.state === 'error' ? (
            <Pressable onPress={retry} className="h-10 justify-center rounded-full bg-primary px-5"><Text className="text-[13px] font-semibold text-on-primary">Reintentar</Text></Pressable>
          ) : null}
        </View>
      )}
      <ErrorLine text={error} />
    </View>
  );
}

/** «Tomar foto» of something (the tape measure, a delivery note): the rear camera, and it goes up at once; the form carries its id. A signature uses `LiveSelfie`, not this. */
/** A box to mark, the whole row its target. */
export function CheckField({ field, value, error, onChange }: FieldProps<'check'>) {
  const colors = useColores();
  const on = value === true;
  return (
    <View>
      <Pressable testID={`campo-${field.name}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={field.label} onPress={() => onChange(!on)} className="min-h-[52px] flex-row items-center gap-3 rounded-2xl border border-outline/15 px-3 py-2">
        <View className={`h-7 w-7 items-center justify-center rounded-md border ${on ? 'border-primary bg-primary' : 'border-outline/40'}`}>
          {on ? <Check size={18} color={colors['on-primary']} /> : null}
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[15px] font-semibold text-on-surface">{field.label}</Text>
          {field.help ? <Text className="text-[13px] text-on-surface-variant">{field.help}</Text> : null}
        </View>
      </Pressable>
      <ErrorLine text={error} />
    </View>
  );
}

export function PhotoField({ field, value, error, onChange, upload, opensCamera, onCameraDismissed }: FieldProps<'photo'> & { upload: PhotoUpload; opensCamera?: boolean; onCameraDismissed?: () => void }) {
  const colors = useColores();
  const kept = useKeptPhotos();
  const [preview, setPreview] = useState<string | null>(() => kept[String(value)] ?? null);
  const [status, setStatus] = useState<{ busy: boolean; message?: string }>({ busy: false });
  const [aiming, setAiming] = useState(false);
  const [viewing, setViewing] = useState(false);
  const take = async () => {
    if (await cameraAllowed()) {
      setAiming(true);
    } else setStatus({ busy: false, message: CAMERA_DENIED });
  };
  // A report's photo goes straight to the camera (José 06/11): the form waits behind it, with the rest.
  useEffect(() => {
    if (opensCamera) void take();
  }, []);
  const keep = async (shot: CameraShot, stampOf: () => Promise<FormPhotoStamp | undefined>) => {
    setAiming(false);
    setPreview(shot.uri);
    setStatus({ busy: true });
    onChange(undefined);
    const uploaded = await upload(shot, await stampOf());
    if (uploaded.ok) onChange(uploaded.fileId);
    setStatus({ busy: false, ...(uploaded.ok ? {} : { message: uploaded.message }) });
  };
  const fromGallery = async () => {
    const picked = await pickFromGallery(Boolean(field.plainGallery));
    if (picked) await keep(picked.shot, async () => picked.stamp);
  };
  const dismiss = () => {
    setAiming(false);
    if (!preview) onCameraDismissed?.();
  };
  return (
    <View className="flex-row items-center gap-4 rounded-2xl border border-outline/15 p-3">
      <Pressable testID={`ver-${field.name}`} accessibilityLabel="Ver la foto" disabled={!preview} onPress={() => setViewing(true)} className="items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-outline/30 bg-background" style={{ width: SELFIE, height: SELFIE }}>
        {preview ? <Image source={{ uri: preview }} style={{ width: SELFIE, height: SELFIE }} /> : <Camera size={30} color={colors['on-surface-variant']} />}
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-semibold text-on-surface">{field.label}</Text>
        {field.help ? <Text className="text-[13px] text-on-surface-variant">{field.help}</Text> : null}
        <Pressable testID={`campo-${field.name}`} disabled={status.busy} onPress={() => void take()} className={`mt-2 min-h-[44px] flex-row items-center justify-center gap-2 rounded-xl border border-outline/25 ${status.busy ? 'opacity-50' : ''}`}>
          {status.busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Camera size={17} color={colors.primary} />}
          <Text className="text-[15px] font-semibold text-on-surface">{status.busy ? 'Subiendo…' : value ? 'Cambiar foto' : 'Tomar foto'}</Text>
        </Pressable>
        {field.gallery ? (
          <Pressable testID={`galeria-${field.name}`} accessibilityLabel="Elegir de la galería" disabled={status.busy} onPress={() => void fromGallery()} className="mt-2 min-h-[44px] flex-row items-center justify-center gap-2 rounded-xl border border-outline/25">
            <ImageIcon size={17} color={colors.primary} />
            <Text className="text-[15px] font-semibold text-on-surface">Galería</Text>
          </Pressable>
        ) : null}
        <ErrorLine text={status.message ?? error} />
      </View>
      {aiming ? <FormCamera title={field.label} onShot={(shot, stamp) => void keep(shot, async () => stamp)} onClose={dismiss} onGallery={field.gallery ? () => (setAiming(false), void fromGallery()) : undefined} /> : null}
      <VisorDeFoto foto={viewing ? preview : null} titulo={field.label} onCerrar={() => setViewing(false)} />
    </View>
  );
}
