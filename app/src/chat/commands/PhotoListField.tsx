import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { formShotFiles, type FormField, type FormPhotoStamp } from '@lilachat/shared';
import { useFileViewer } from '../../spaces/clients/useFileViewer';
import { useColores } from '../../ui/tema';
import { CAMERA_DENIED, cameraAllowed, FormCamera, type CameraShot } from '../camara/FormCamera';
import type { PhotoUpload } from './AppFormFields';
import { useKeptPhotos } from './offline/keptPhotos';
import { pickFromGallery } from './galleryPick';

type PhotoList = Extract<FormField, { kind: 'photo' }>;
type Shot = { key: string; uri: string; fileId: string | null };
const THUMB = 84;

/** What the form already had: only a refused send opened again («Corregir»). */
const shotsKept = (value: unknown, kept: Readonly<Record<string, string>>): Shot[] => (Array.isArray(value) ? value : []).flatMap((id: string) => (kept[id] ? [{ key: id, uri: kept[id], fileId: id }] : []));

/**
 * Several photos (José, 24/10: the tank tape and the material receipt): take
 * one, take another, remove any and take it again. Each goes up at once; the
 * form carries the list of ids in the order taken. The web's twin is
 * `PhotoListField` there.
 */
export function PhotoListField(props: { field: PhotoList; value?: unknown; error?: string; onChange: (value: unknown) => void; upload: PhotoUpload }) {
  const colors = useColores();
  const kept = useKeptPhotos();
  const [shots, setShots] = useState<Shot[]>(() => shotsKept(props.value, kept));
  const [message, setMessage] = useState<string | undefined>();
  const report = (next: Shot[]) => {
    setShots(next);
    const ids = next.map((shot) => shot.fileId).filter((id): id is string => id !== null);
    props.onChange(ids.length ? ids : undefined);
  };
  const [aiming, setAiming] = useState(false);
  const keep = async (picked: CameraShot, stampOf: () => Promise<FormPhotoStamp | undefined>) => {
    const shot: Shot = { key: `${Date.now()}`, uri: picked.uri, fileId: null };
    setAiming(false);
    setMessage(undefined);
    setShots((before) => [...before, shot]);
    const uploaded = await props.upload(picked, await stampOf());
    setShots((before) => {
      const next = uploaded.ok ? before.map((one) => (one.key === shot.key ? { ...one, fileId: uploaded.fileId } : one)) : before.filter((one) => one.key !== shot.key);
      const ids = next.map((one) => one.fileId).filter((id): id is string => id !== null);
      props.onChange(ids.length ? ids : undefined);
      return next;
    });
    if (!uploaded.ok) setMessage(uploaded.message);
  };
  /** The camera or the gallery (José 06/11). A file marked `x-gallery: true` goes unstamped: a transfer receipt is a screenshot, E2E 28/10. */
  const take = async (source: 'camera' | 'gallery') => {
    if (source === 'camera') {
      if (await cameraAllowed()) {
        setAiming(true);
      } else setMessage(CAMERA_DENIED);
      return;
    }
    const picked = await pickFromGallery(Boolean(props.field.plainGallery));
    if (picked) await keep(picked.shot, async () => picked.stamp);
  };
  const uploading = shots.some((shot) => shot.fileId === null);
  // A tap opens the photo big, swiping through the rest (Wilson via José 09/11); the X still removes it.
  const viewer = useFileViewer();
  const files = formShotFiles(shots.map((shot) => shot.uri), props.field.label);
  const full = shots.length >= props.field.max;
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
            <Pressable testID={`quitar-foto-${props.field.name}-${index}`} accessibilityLabel={`Quitar la foto ${index + 1}`} onPress={() => report(shots.filter((one) => one.key !== shot.key))} className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-black/60">
              <X size={15} color="white" />
            </Pressable>
          </View>
        ))}
        {full ? null : (
          <Pressable testID={`campo-${props.field.name}`} accessibilityLabel="Tomar otra foto" disabled={uploading} onPress={() => void take('camera')} className={`items-center justify-center gap-1 rounded-xl border-2 border-dashed border-outline/30 ${uploading ? 'opacity-50' : ''}`} style={{ width: THUMB, height: THUMB }}>
            <Camera size={22} color={colors.primary} />
            <Text className="text-[12px] font-semibold text-primary">{shots.length ? 'Otra' : 'Tomar'}</Text>
          </Pressable>
        )}
        {full || !props.field.gallery ? null : (
          <Pressable testID={`galeria-${props.field.name}`} accessibilityLabel="Elegir de la galería" disabled={uploading} onPress={() => void take('gallery')} className={`items-center justify-center gap-1 rounded-xl border-2 border-dashed border-outline/30 ${uploading ? 'opacity-50' : ''}`} style={{ width: THUMB, height: THUMB }}>
            <ImageIcon size={22} color={colors.primary} />
            <Text className="text-[12px] font-semibold text-primary">Galería</Text>
          </Pressable>
        )}
      </View>
      {viewer.viewer}
      {message ?? props.error ? <Text className="mt-1 text-[13px] text-error">{message ?? props.error}</Text> : null}
      {aiming ? <FormCamera title={props.field.label} onShot={(shot, stamp) => void keep(shot, async () => stamp)} onClose={() => setAiming(false)} onGallery={props.field.gallery ? () => (setAiming(false), void take('gallery')) : undefined} /> : null}
    </View>
  );
}
