import { useMemo } from 'react';
import { View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { RotateCcw } from 'lucide-react-native';
import type { TimemarkStampAsked } from '@lilachat/shared';
import { reportarError } from '../../ui/reportarError';
import { CropEditor } from '../crop/CropEditor';
import type { FotoElegida } from '../envioDeFotos';
import { Camera, type TakenMedia, type TakenStep } from './Camera';
import { CameraPanel, DoneMark, PanelButton } from './CameraPanel';
import { isVideo, type Burst } from './cameraTypes';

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
  const { burst, crop, onGallery } = ask;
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
      onClose={() => onFinish(null)}
      renderTaken={(step) => crop ? <CropTaken step={step} aspect={crop.aspect} onDone={onFinish} /> : <ReviewButtons step={step} onUse={() => onFinish(capturedOf(step.taken))} />}
    />
  );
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
