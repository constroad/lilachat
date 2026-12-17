import { useRef } from 'react';
import { Camera, FileText, Image as ImageIcon, Loader2, X } from 'lucide-react';
import { fileStampOf, type FormField, type FormPhotoStamp, type PhotoProposal, type StepSession, type StepShot } from '@lilachat/shared';
import { cameraEnvironment, liveCameraFits, stampOfFile } from '../../camera/shotStamp';
import { openWebCamera } from '../../camera/cameraRequests';
import { BigOption, IconSquare, TextLink } from './stepPieces';

type PhotoDefinition = Extract<FormField, { kind: 'photo' }>;
export type StepUpload = (file: File, stamp?: FormPhotoStamp) => Promise<{ ok: true; fileId: string } | { ok: false; message: string }>;
export type StepPhotoDeps = { session: StepSession; upload: StepUpload; read: (fileId: string) => Promise<PhotoProposal> };
const PICTURES = 'image/jpeg,image/png,image/webp,image/heic';
const PDF = 'application/pdf';

/** The camera, the pictures and the files of a photo question; each goes up at once. */
export function useStepPhotos(field: PhotoDefinition, { session, upload, read }: StepPhotoDeps) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const document = useRef<HTMLInputElement>(null);
  const add = (file: File | null | undefined) => {
    if (!file) return;
    const stamp = file.type === PDF ? undefined : (stampOfFile(file) ?? fileStampOf(field, file.lastModified));
    void session.addShot(field.name, { uri: URL.createObjectURL(file), mime: file.type || 'image/jpeg', size: file.size, name: file.type === PDF ? file.name : undefined }, () => upload(file, stamp), read);
  };
  const picker = (ref: typeof camera, testId: string, accept: string, capture?: 'environment') => <input ref={ref} type="file" data-testid={testId} accept={accept} capture={capture} className="hidden" onChange={(event) => { add(event.target.files?.[0]); event.target.value = ''; }} />;
  return {
    /** Obrix's own camera on a phone; the system's, or the file picker on a computer, where there is none. */
    shoot: () => (liveCameraFits(cameraEnvironment(), { gallery: false }) ? void openWebCamera({ title: field.label }).then(add) : camera.current?.click()),
    gallery: () => gallery.current?.click(),
    file: () => document.current?.click(),
    inputs: <>{picker(camera, `archivo-${field.name}`, PICTURES, 'environment')}{picker(gallery, `imagen-${field.name}`, PICTURES)}{field.pdf ? picker(document, `pdf-${field.name}`, PDF) : null}</>,
  };
}
type Photos = ReturnType<typeof useStepPhotos>;

export function SnapButton({ field, photos, again }: { field: PhotoDefinition; photos: Photos; again?: boolean }) {
  return (
    <>
      <button type="button" data-testid={`campo-${field.name}`} onClick={photos.shoot} className={`flex w-full shrink-0 items-center justify-center gap-3 rounded-[30px] bg-surface font-bold text-primary ${again ? 'min-h-[68px] text-[17px]' : 'min-h-[220px] flex-col text-[21px]'}`}>
        <Camera size={again ? 26 : 46} />
        {again ? 'Tomar otra foto' : 'Tomar foto'}
      </button>
      {field.gallery ? <TextLink testId={`galeria-${field.name}`} label="Elegir de la galería" onClick={photos.gallery} /> : null}
    </>
  );
}

const RemoveButton = (props: { testId: string; onClick: () => void }) => <button type="button" data-testid={props.testId} aria-label="Quitar la foto" onClick={props.onClick} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-black/65 text-white"><X size={22} /></button>;

/** The photos of the load: two per row, each with its X, and another one while they fit. */
export function PhotosStep({ field, deps, shots }: { field: PhotoDefinition; deps: StepPhotoDeps; shots: readonly StepShot[] }) {
  const photos = useStepPhotos(field, deps);
  return (
    <>
      {shots.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {shots.map((shot, index) => (
            <div key={shot.key} className="relative h-[168px] overflow-hidden rounded-[26px] bg-surface">
              <img src={shot.uri} alt={`Foto ${index + 1}`} className="h-full w-full object-cover" />
              {shot.fileId === null ? <span className="absolute inset-0 grid place-items-center bg-black/40"><Loader2 size={34} className="animate-spin text-white" /></span> : null}
              <RemoveButton testId={`quitar-foto-${field.name}-${index}`} onClick={() => deps.session.removeShot(field.name, shot.key)} />
            </div>
          ))}
        </div>
      ) : null}
      {shots.length < field.max ? <SnapButton field={field} photos={photos} again={shots.length > 0} /> : null}
      {photos.inputs}
    </>
  );
}

/** The photo being read, with the line that goes over it. */
export function BigPhoto(props: { uri: string | null; tall?: boolean; scanning: boolean; label: string; onRemove?: () => void }) {
  return (
    <div className={`relative w-full shrink-0 overflow-hidden rounded-[30px] bg-surface ${props.tall ? 'h-[300px]' : 'h-[216px]'}`}>
      {props.uri ? <img src={props.uri} alt={props.label} className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-on-surface-variant"><FileText size={64} /></span>}
      {props.scanning ? <span aria-hidden className="absolute inset-x-0 top-0 h-full animate-[form-scan_1.2s_ease-in-out_infinite_alternate] border-t-4 border-primary motion-reduce:animate-none" /> : null}
      {props.onRemove ? <RemoveButton testId="quitar-foto" onClick={props.onRemove} /> : null}
    </div>
  );
}

/** «Primero, el voucher»: the camera, a picture, and a PDF only when the app takes one. */
export function VoucherStep({ field, deps, shot, reading, scanning }: { field: PhotoDefinition; deps: StepPhotoDeps; shot?: StepShot; reading: boolean; /** Only a reading that takes its time is drawn. */ scanning: boolean }) {
  const photos = useStepPhotos(field, deps);
  if (reading) return <><BigPhoto uri={shot?.mime === PDF ? null : (shot?.uri ?? null)} tall scanning={scanning} label="Voucher" />{shot?.fileId ? <TextLink testId="btn-escribir-yo" label="Escribirlo yo" onClick={() => deps.session.skipReading()} /> : null}</>;
  return (
    <>
      <BigOption testId={`campo-${field.name}`} title="Tomar foto" lines={['Con la cámara']} lead={<IconSquare icon={Camera} />} onClick={photos.shoot} />
      {field.gallery ? <BigOption testId={`galeria-${field.name}`} title="Elegir una imagen" lines={['Captura de Yape o del banco']} lead={<IconSquare icon={ImageIcon} />} onClick={photos.gallery} /> : null}
      {field.pdf ? <BigOption testId={`btn-pdf-${field.name}`} title="Elegir un archivo" lines={['PDF del banco']} lead={<IconSquare icon={FileText} />} onClick={photos.file} /> : null}
      {photos.inputs}
    </>
  );
}
