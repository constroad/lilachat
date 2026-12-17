import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { fileStampOf, formShotFiles, type BurstReceipt, type FormPhotoStamp, type FormField } from '@lilachat/shared';
import { usePortalFileViewer } from '../../spaces/clients/PortalFileViewer';
import { useKeptPhotos } from './offline/keptPhotos';
import { stampOfFile } from '../camera/shotStamp';
import { shootOrPick } from '../camera/cameraRequests';
import { photoFieldAsk } from './photoFieldAsk';
import { inTurns } from '../camera/inTurns';

type PhotoList = Extract<FormField, { kind: 'photo' }>;
type Shot = { key: string; preview: string; fileId: string | null };
type Upload = (file: File, stamp?: FormPhotoStamp) => Promise<{ ok: true; fileId: string } | { ok: false; message: string }>;

/** What the form already had: only a refused send opened again («Corregir»). */
const shotsKept = (value: unknown, kept: Readonly<Record<string, string>>): Shot[] => (Array.isArray(value) ? value : []).flatMap((id: string) => (kept[id] ? [{ key: id, preview: kept[id], fileId: id }] : []));

/** The photos of one field and what goes up, one after another. They may land with the camera still open, so the list of now is kept beside the drawn one. */
function usePhotoList({ field, value, onChange, upload }: { field: PhotoList; value?: unknown; onChange: (value: unknown) => void; upload: Upload }) {
  const kept = useKeptPhotos();
  const [shots, setShots] = useState<Shot[]>(() => shotsKept(value, kept));
  const [message, setMessage] = useState<string | undefined>();
  const now = useRef(shots);
  const props = useRef({ onChange, upload });
  useEffect(() => {
    props.current = { onChange, upload };
  });
  const [send] = useState(inTurns);
  const count = useRef(0);
  const change = (next: Shot[]) => setShots((now.current = next));
  const publish = () => {
    const ids = now.current.map((shot) => shot.fileId).filter((id): id is string => id !== null);
    props.current.onChange(ids.length ? ids : undefined);
  };
  const remove = (key: string) => {
    change(now.current.filter((shot) => shot.key !== key));
    publish();
  };
  const goUp = async (file: File, key: string): Promise<boolean> => {
    // Taken back before its turn: nothing to send.
    if (!now.current.some((shot) => shot.key === key)) return false;
    const uploaded = await props.current.upload(file, stampOfFile(file) ?? fileStampOf(field, file.lastModified));
    if (!uploaded.ok) setMessage(uploaded.message);
    change(uploaded.ok ? now.current.map((one) => (one.key === key ? { ...one, fileId: uploaded.fileId } : one)) : now.current.filter((one) => one.key !== key));
    publish();
    return uploaded.ok;
  };
  const addOne = (file: File): BurstReceipt => {
    const key = `${(count.current += 1)}-${file.name}`;
    change([...now.current, { key, preview: URL.createObjectURL(file), fileId: null }]);
    return { sent: send(() => goUp(file, key)), remove: () => remove(key) };
  };
  const room = field.max - shots.length;
  /** A new round forgets what the last one said; within a round, a photo that failed stays said. */
  const clear = () => setMessage(undefined);
  const add = (files: FileList | File[] | null) => Array.from(files ?? []).slice(0, field.max - now.current.length).forEach(addOne);
  return { shots, message, clear, room, add, addOne, remove };
}

/**
 * Several photos (José, 24/10: the tank tape and the material receipt): add,
 * remove any and add again. Each goes up at once; the form carries the ids in
 * order. With room for more than one the camera stays open (José 17/12).
 * The APK's twin is `PhotoListField` there.
 */
export function PhotoListField({ field, value, error, onChange, upload }: { field: PhotoList; value?: unknown; error?: string; onChange: (value: unknown) => void; upload: Upload }) {
  const input = useRef<HTMLInputElement>(null);
  const { shots, message, clear, room, add, addOne, remove } = usePhotoList({ field, value, onChange, upload });
  const shoot = () => {
    clear();
    shootOrPick(photoFieldAsk(field, room, addOne), { gallery: field.plainGallery }, () => input.current?.click(), (file) => add([file]));
  };
  const uploading = shots.some((shot) => shot.fileId === null);
  // A tap opens the photo big, swiping through the rest (Wilson via José 09/11); the X still removes it.
  const viewer = usePortalFileViewer();
  const files = formShotFiles(shots.map((shot) => shot.preview), field.label);
  return (
    <div data-testid={`fotos-${field.name}`} className="rounded-2xl border border-outline/15 p-3">
      <p className="text-[14px] font-semibold">{field.label}</p>
      {field.help ? <p className="text-[12px] text-on-surface-variant">{field.help}</p> : null}
      <p className="text-[12px] text-on-surface-variant">{`${shots.length} de ${field.max}${field.min > 1 ? ` · al menos ${field.min}` : ''}`}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {shots.map((shot, index) => (
          <div key={shot.key} className="relative h-20 w-20 overflow-hidden rounded-xl border border-outline/20">
            <button type="button" data-testid={`ver-foto-${field.name}-${index}`} aria-label={`Ver la foto ${index + 1}`} onClick={() => files[index] && viewer.open(files[index], files)} className="block h-full w-full"><img src={shot.preview} alt="" className="h-full w-full object-cover" /></button>
            {shot.fileId === null ? <span className="absolute inset-0 grid place-items-center bg-on-surface/40"><Loader2 size={18} className="animate-spin text-surface" /></span> : null}
            <button type="button" data-testid={`quitar-foto-${field.name}-${index}`} aria-label={`Quitar la foto ${index + 1}`} onClick={() => remove(shot.key)} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-on-surface/70 text-surface"><X size={13} /></button>
          </div>
        ))}
        {shots.length >= field.max ? null : (
          <button type="button" data-testid={`campo-${field.name}`} disabled={uploading} onClick={shoot} className="grid h-20 w-20 place-items-center rounded-xl border-2 border-dashed border-outline/30 text-primary disabled:opacity-50">
            <span className="flex flex-col items-center gap-0.5 text-[12px] font-semibold"><Camera size={20} />{shots.length ? 'Otra' : 'Agregar'}</span>
          </button>
        )}
      </div>
      <input ref={input} data-testid={`archivo-${field.name}`} type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic" className="hidden" onChange={(event) => { add(event.target.files); event.target.value = ''; }} />
      {viewer.viewer}
      {message ?? error ? <p role="alert" className="mt-1 text-[12px] text-error">{message ?? error}</p> : null}
    </div>
  );
}
