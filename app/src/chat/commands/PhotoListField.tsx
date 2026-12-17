import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { formShotFiles, type FormField, type FormPhotoStamp } from '@lilachat/shared';
import { useFileViewer } from '../../spaces/clients/useFileViewer';
import { useColores } from '../../ui/tema';
import { openCamera, type CapturedShot } from '../camara/cameraRequests';
import { CAMERA_DENIED, type CameraShot } from '../camara/FormCamera';
import type { PhotoUpload } from './AppFormFields';
import { useKeptPhotos } from './offline/keptPhotos';
import { pickFromGallery } from './galleryPick';
import { PhotoList, photoIdsOf, type ListedPhoto } from './photoList';

type PhotoField = Extract<FormField, { kind: 'photo' }>;
const THUMB = 84;

/** The field's photos on screen, and the ids the form carries. */
function usePhotoList({ value, onChange, upload }: { value?: unknown; onChange: (value: unknown) => void; upload: PhotoUpload }) {
  const kept = useKeptPhotos();
  const [shots, setShots] = useState<readonly ListedPhoto[]>(() => shotsKept(value, kept));
  const [message, setMessage] = useState<string | undefined>();
  const latest = useRef(onChange);
  latest.current = onChange;
  const [list] = useState(() => new PhotoList(shots, (photos) => (setShots(photos), latest.current(photoIdsOf(photos)))));
  const add = (picked: CameraShot, stamp: FormPhotoStamp | undefined) => {
    setMessage(undefined);
    return list.add(picked.uri, () => upload(picked, stamp), setMessage);
  };
  return { shots, message, setMessage, add, remove: list.remove };
}

/** What the form already had: only a refused send opened again («Corregir»). */
const shotsKept = (value: unknown, kept: Readonly<Record<string, string>>): ListedPhoto[] => (Array.isArray(value) ? value : []).flatMap((id: string) => (kept[id] ? [{ key: id, uri: kept[id], fileId: id }] : []));

/**
 * Several photos (José, 24/10: the tank tape and the material receipt): take
 * one, take another, remove any and take it again. Each goes up at once; the
 * form carries the list of ids in the order taken. The web's twin is
 * `PhotoListField` there.
 */
export function PhotoListField(props: { field: PhotoField; value?: unknown; error?: string; onChange: (value: unknown) => void; upload: PhotoUpload }) {
  const { field } = props;
  const colors = useColores();
  const { shots, message, setMessage, add, remove } = usePhotoList(props);
  const room = field.max - shots.length;
  /** The camera or the gallery (José 06/11). A file marked `x-gallery: true` goes unstamped: a transfer receipt is a screenshot, E2E 28/10. */
  const fromGallery = async () => {
    const picked = await pickFromGallery(Boolean(field.plainGallery));
    if (picked) add(picked.shot, picked.stamp);
  };
  // José 17/12: with room for more, the camera stays open and each shot goes up by itself.
  const fromCamera = async () => {
    const burst = room > 1 ? { burst: { max: room, onShot: (shot: CapturedShot) => add(shot, shot.stamp) } } : {};
    const shot = await openCamera({ title: field.label, ...burst, ...(field.gallery ? { onGallery: () => void fromGallery() } : {}) });
    if (shot === 'denied') setMessage(CAMERA_DENIED);
    else if (shot) add(shot, shot.stamp);
  };
  // A tap opens the photo big, swiping through the rest (Wilson via José 09/11); the X still removes it.
  const viewer = useFileViewer();
  const files = formShotFiles(shots.map((shot) => shot.uri), props.field.label);
  const full = room <= 0;
  return (
    <View testID={`fotos-${props.field.name}`} className="rounded-2xl border border-outline/15 p-3">
      <Text className="text-[15px] font-semibold text-on-surface">{props.field.label}</Text>
      {props.field.help ? <Text className="text-[13px] text-on-surface-variant">{props.field.help}</Text> : null}
      <Text className="mt-0.5 text-[12px] text-on-surface-variant">{`${shots.length} de ${props.field.max}${props.field.min > 1 ? ` · al menos ${props.field.min}` : ''}`}</Text>
      <View className="mt-2 flex-row flex-wrap gap-2">
        {shots.map((shot, index) => (
          <View key={shot.key} className="overflow-hidden rounded-xl border border-outline/20" style={{ width: THUMB, height: THUMB }}>
            <Pressable testID={`ver-foto-${props.field.name}-${index}`} accessibilityLabel={`Ver la foto ${index + 1}`} onPress={() => files[index] && viewer.open(files[index], files)}>
              <Image source={{ uri: shot.uri }} style={{ width: THUMB, height: THUMB }} />
            </Pressable>
            {shot.fileId === null ? <View className="absolute inset-0 items-center justify-center bg-black/40"><ActivityIndicator color="white" /></View> : null}
            <Pressable testID={`quitar-foto-${props.field.name}-${index}`} accessibilityLabel={`Quitar la foto ${index + 1}`} onPress={() => remove(shot.key)} className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-black/60">
              <X size={15} color="white" />
            </Pressable>
          </View>
        ))}
        {full ? null : (
          <Pressable testID={`campo-${props.field.name}`} accessibilityLabel="Tomar otra foto" onPress={() => void fromCamera()} className="items-center justify-center gap-1 rounded-xl border-2 border-dashed border-outline/30" style={{ width: THUMB, height: THUMB }}>
            <Camera size={22} color={colors.primary} />
            <Text className="text-[12px] font-semibold text-primary">{shots.length ? 'Otra' : 'Tomar'}</Text>
          </Pressable>
        )}
        {full || !props.field.gallery ? null : (
          <Pressable testID={`galeria-${props.field.name}`} accessibilityLabel="Elegir de la galería" onPress={() => void fromGallery()} className="items-center justify-center gap-1 rounded-xl border-2 border-dashed border-outline/30" style={{ width: THUMB, height: THUMB }}>
            <ImageIcon size={22} color={colors.primary} />
            <Text className="text-[12px] font-semibold text-primary">Galería</Text>
          </Pressable>
        )}
      </View>
      {viewer.viewer}
      {message ?? props.error ? <Text className="mt-1 text-[13px] text-error">{message ?? props.error}</Text> : null}
    </View>
  );
}
