import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Camera, FileText, Image as ImageIcon, X } from 'lucide-react-native';
import type { FormField, FormPhotoStamp, PhotoProposal, StepFile, StepSession, StepShot } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { openCamera, type CapturedShot } from '../../camara/cameraRequests';
import { CAMERA_DENIED } from '../../camara/FormCamera';
import type { PhotoUpload } from '../AppFormFields';
import { pickFromGallery } from '../galleryPick';
import { uploadInTurn } from '../useUploadsInTurn';
import { stepReceiptOf } from './stepBurst';
import { BigOption, IconSquare, TextLink } from './stepPieces';

type PhotoDefinition = Extract<FormField, { kind: 'photo' }>;
export type StepPhotoDeps = { session: StepSession; upload: PhotoUpload; read: (fileId: string) => Promise<PhotoProposal> };

const THUMB_HEIGHT = 168;
const LEVEL_PHOTO_HEIGHT = 216;
const SCAN_MS = 1200;
const SCAN_LINE = 4;
const PDF = 'application/pdf';

/** The camera, the gallery and the files of a photo question; each shot goes up at once. With `room` for more than one, the camera stays open (José 17/12). */
export function useStepPhotos(field: PhotoDefinition, { session, upload, read }: StepPhotoDeps, room = 1) {
  const [denied, setDenied] = useState(false);
  const add = (file: StepFile, stamp?: FormPhotoStamp) => stepReceiptOf(session, field.name, file, () => uploadInTurn(upload)({ uri: file.uri, mime: file.mime }, stamp), read);
  const addShot = ({ uri, mime, stamp }: CapturedShot) => add({ uri, mime }, stamp);
  const shoot = async () => {
    Keyboard.dismiss();
    const shot = await openCamera({ title: field.label, ...(room > 1 ? { burst: { max: room, onShot: addShot } } : {}), ...(field.gallery ? { onGallery: () => void gallery() } : {}) });
    setDenied(shot === 'denied');
    if (shot && shot !== 'denied') addShot(shot);
  };
  const gallery = async () => {
    const picked = await pickFromGallery(Boolean(field.plainGallery));
    if (picked) add(picked.shot, picked.stamp);
  };
  const file = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: PDF, copyToCacheDirectory: true, multiple: false });
    const asset = picked.canceled ? undefined : picked.assets[0];
    if (asset) add({ uri: asset.uri, mime: PDF, name: asset.name, size: asset.size });
  };
  return { shoot: () => void shoot(), gallery: () => void gallery(), file: () => void file(), problem: denied ? CAMERA_DENIED : undefined };
}
type Photos = ReturnType<typeof useStepPhotos>;

/** The big «Tomar foto», or the slim one once there is a photo. */
export function SnapButton({ field, photos, again }: { field: PhotoDefinition; photos: Photos; again?: boolean }) {
  const colors = useColores();
  return (
    <>
      <Pressable testID={`campo-${field.name}`} accessibilityRole="button" onPress={photos.shoot} className={`items-center justify-center gap-3 rounded-[30px] bg-surface ${again ? 'min-h-[68px] flex-row' : 'min-h-[220px]'}`}>
        <Camera size={again ? 26 : 46} color={colors.primary} />
        <Text className={`font-bold text-primary ${again ? 'text-[17px]' : 'text-[21px]'}`}>{again ? 'Tomar otra foto' : 'Tomar foto'}</Text>
      </Pressable>
      {field.gallery ? <TextLink testID={`galeria-${field.name}`} label="Elegir de la galería" onPress={photos.gallery} /> : null}
    </>
  );
}

function RemoveButton(props: { testID: string; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} accessibilityRole="button" accessibilityLabel="Quitar la foto" onPress={props.onPress} hitSlop={8} className="absolute right-2 top-2 h-11 w-11 items-center justify-center rounded-full bg-black/65">
      <X size={22} color="white" />
    </Pressable>
  );
}

/** The photos of the load: two per row, each with its X, and another one while they fit. */
export function PhotosStep({ field, deps, shots }: { field: PhotoDefinition; deps: StepPhotoDeps; shots: readonly StepShot[] }) {
  const photos = useStepPhotos(field, deps, field.max - shots.length);
  return (
    <>
      <View className="flex-row flex-wrap justify-between gap-y-2.5">
        {shots.map((shot, index) => (
          <View key={shot.key} className="overflow-hidden rounded-[26px] bg-surface" style={{ width: '48.5%', height: THUMB_HEIGHT }}>
            <Image accessibilityLabel={`Foto ${index + 1}`} source={{ uri: shot.uri }} style={{ width: '100%', height: '100%' }} />
            {shot.fileId === null ? <View className="absolute inset-0 items-center justify-center bg-black/40"><ActivityIndicator size="large" color="white" /></View> : null}
            <RemoveButton testID={`quitar-foto-${field.name}-${index}`} onPress={() => deps.session.removeShot(field.name, shot.key)} />
          </View>
        ))}
      </View>
      {shots.length < field.max ? <SnapButton field={field} photos={photos} again={shots.length > 0} /> : null}
      {photos.problem ? <Text className="px-3 text-[16px] text-error">{photos.problem}</Text> : null}
    </>
  );
}

/** The photo being read, with the line that goes over it. */
export function BigPhoto(props: { uri: string | null; height?: number; scanning: boolean; label: string; onRemove?: () => void }) {
  const colors = useColores();
  const height = props.height ?? LEVEL_PHOTO_HEIGHT;
  const at = useSharedValue(0);
  useEffect(() => {
    if (props.scanning) at.value = withRepeat(withTiming(1, { duration: SCAN_MS }), -1, true);
    return () => cancelAnimation(at);
  }, [props.scanning, at]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: at.value * (height - SCAN_LINE) }] }));
  return (
    <View className="overflow-hidden rounded-[30px] bg-surface" style={{ height }}>
      {props.uri ? <Image accessibilityLabel={props.label} source={{ uri: props.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View className="flex-1 items-center justify-center"><FileText size={64} color={colors['on-surface-variant']} /></View>}
      {props.scanning ? <Animated.View className="absolute left-0 right-0 top-0 bg-primary" style={[{ height: SCAN_LINE }, line]} /> : null}
      {props.onRemove ? <RemoveButton testID="quitar-foto" onPress={props.onRemove} /> : null}
    </View>
  );
}

/** «Primero, el voucher»: the camera, a picture, and a PDF only when the app takes one. */
export function VoucherStep({ field, deps, shot, reading, scanning }: { field: PhotoDefinition; deps: StepPhotoDeps; shot?: StepShot; reading: boolean; /** Only a reading that takes its time is drawn. */ scanning: boolean }) {
  const photos = useStepPhotos(field, deps);
  if (reading) {
    return (
      <>
        <BigPhoto uri={shot?.mime === PDF ? null : (shot?.uri ?? null)} height={300} scanning={scanning} label="Voucher" />
        {shot?.fileId ? <TextLink testID="btn-escribir-yo" label="Escribirlo yo" onPress={() => deps.session.skipReading()} /> : null}
      </>
    );
  }
  return (
    <>
      <BigOption testID={`campo-${field.name}`} title="Tomar foto" lines={['Con la cámara']} lead={<IconSquare icon={Camera} />} onPress={photos.shoot} />
      {field.gallery ? <BigOption testID={`galeria-${field.name}`} title="Elegir una imagen" lines={['Captura de Yape o del banco']} lead={<IconSquare icon={ImageIcon} />} onPress={photos.gallery} /> : null}
      {field.pdf ? <BigOption testID={`archivo-${field.name}`} title="Elegir un archivo" lines={['PDF del banco']} lead={<IconSquare icon={FileText} />} onPress={photos.file} /> : null}
      {photos.problem ? <Text className="px-3 text-[16px] text-error">{photos.problem}</Text> : null}
    </>
  );
}
