import { useMemo, useState } from 'react';
import { View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { RotateCcw } from 'lucide-react-native';
import type { TimemarkStampAsked } from '@lilachat/shared';
import { reportarError } from '../../ui/reportarError';
import { CropEditor } from '../crop/CropEditor';
import type { FotoElegida } from '../envioDeFotos';
import { Camera, type ByHandStep, type TakenMedia, type TakenStep } from './Camera';
import { CameraPanel, DoneMark, PanelButton } from './CameraPanel';
import { isVideo, type Burst, type CameraMeasure } from './cameraTypes';
import { MeasurePanel } from './MeasurePanel';

export type CameraShot = { uri: string; mime: string; /** A video's length, for the ticket's limit. */ seconds?: number };
export type CapturedShot = CameraShot & { stamp: TimemarkStampAsked };
export type CameraAsk = {
  title: string;
  /** What to aim at, over the zoom. */
  hint?: string;
  /** Foto / Video with this ceiling (an observation: 30 s, the Drive: 60 s); `first` opens on Video. */
  video?: { maxSeconds: number; first?: boolean };
  /** It stays open, gives each shot at once and nobody reviews it; what was taken is not in the answer. */
  burst?: Burst<CapturedShot>;
  /** A picture with this shape (width over height) and no stamp: after the shot comes the crop. */
  crop?: { aspect: number };
  /** The number this photo shows: read, corrected and saved without leaving the camera. */
  measure?: CameraMeasure<CapturedShot>;
  /** The gallery's button: the camera closes first. */
  onGallery?: () => void;
};

export const CAMERA_DENIED = 'Permite la cámara para tomar la foto.';

/**
 * Asks only when it has to. Android refuses a request while another one is open,
 * and the report's GPS may be asking for its own permission at this very moment.
 */
export async function cameraAllowed(): Promise<boolean> {
  try {
    const current = await ImagePicker.getCameraPermissionsAsync();
    return current.granted || (await ImagePicker.requestCameraPermissionsAsync()).granted;
  } catch (error) {
    reportarError('FormCamera.cameraAllowed', error);
    return false;
  }
}

const capturedOf = (taken: TakenMedia): CapturedShot => ({ uri: taken.uri, mime: taken.mime, ...(taken.seconds === undefined ? {} : { seconds: taken.seconds }), stamp: taken.stamp ?? { timemark: true, point: null, logo: false, takenAt: taken.takenAt } });

/**
 * The APK's one camera (`Camera`) for everything but the chat (José 12/11, designs cam-01…cam-06): one shot is looked at
 * with its stamp, then «Repetir» or «Usar foto»; a burst goes straight to who asked; a picture is cropped.
 */
export function FormCamera({ ask, onFinish }: { ask: CameraAsk; onFinish: (shot: CapturedShot | null) => void }) {
  const { burst, crop, measure, onGallery } = ask;
  const [first] = useState(() => (measure?.picture ? { uri: measure.picture, mime: 'image/jpeg', fileName: '', takenAt: '' } : undefined));
  const done = () => onFinish(null);
  return (
    <Camera
      testID="camara-formulario"
      title={ask.title}
      hint={ask.hint}
      showShot={!crop}
      plain={Boolean(crop)}
      {...(ask.video ? { video: ask.video } : {})}
      {...(burst ? { burst: { max: burst.max, onShot: (taken: TakenMedia) => burst.onShot(capturedOf(taken)) } } : {})}
      {...(onGallery ? { onGallery: () => (onFinish(null), onGallery()) } : {})}
      {...(first ? { first } : {})}
      {...(measure ? { byHand: ({ layout, insets, back }: ByHandStep) => <MeasurePanel layout={layout} insets={insets} measure={measure} shot={null} backLabel="Volver" onBack={back} onSaved={done} /> } : {})}
      onClose={done}
      renderTaken={(step) => measure ? <MeasureTaken step={step} measure={measure} own={step.taken === first} onSaved={done} /> : crop ? <CropTaken step={step} aspect={crop.aspect} onDone={onFinish} /> : <ReviewButtons step={step} onUse={() => onFinish(capturedOf(step.taken))} />}
    />
  );
}

/** One reading per photo; over the one already kept nothing is read again. */
function MeasureTaken({ step, measure, own, onSaved }: { step: TakenStep; measure: CameraMeasure<CapturedShot>; own: boolean; onSaved: () => void }) {
  const [shot] = useState(() => measure.given ?? (own ? null : measure.read(capturedOf(step.taken))));
  return <MeasurePanel layout={step.layout} insets={step.insets} measure={measure} shot={shot} backLabel="Repetir" onBack={step.retake} onSaved={onSaved} />;
}

/** Designs cam-03/cam-06: the shot with its stamp, then «Repetir» or «Usar foto» / «Usar video». */
function ReviewButtons({ step, onUse }: { step: TakenStep; onUse: () => void }) {
  const { layout, insets, taken, retake } = step;
  return (
    <CameraPanel layout={layout} insets={insets}>
      <View className={layout.landscape ? 'gap-3' : 'flex-row gap-3'}>
        <PanelButton testID="btn-repetir-foto" className={layout.landscape ? '' : 'flex-1'} filled={false} icon={<RotateCcw size={22} color="white" />} label="Repetir" onPress={retake} />
        <PanelButton testID="btn-usar-foto" className={layout.landscape ? '' : 'flex-1'} filled icon={<DoneMark />} label={isVideo(taken) ? 'Usar video' : 'Usar foto'} onPress={onUse} />
      </View>
    </CameraPanel>
  );
}

/** The existing crop over the shot, with its shape fixed; its ✕ takes the picture again. */
function CropTaken({ step, aspect, onDone }: { step: TakenStep; aspect: number; onDone: (shot: CapturedShot) => void }) {
  const { taken, retake } = step;
  // One object per shot: the crop loads its preview again with each new one.
  const photo = useMemo<FotoElegida>(() => ({ uri: taken.uri, fileName: taken.fileName, mimeType: taken.mime, ...(taken.width ? { width: taken.width } : {}), ...(taken.height ? { height: taken.height } : {}) }), [taken]);
  return <CropEditor photo={photo} aspect={aspect} onCancel={retake} onDone={(cropped) => onDone(capturedOf({ ...taken, uri: cropped.uri, mime: cropped.mimeType ?? taken.mime }))} />;
}
