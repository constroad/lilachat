import { useState } from 'react';
import { Camera, Download, ImagePlus, Pencil, Play, Trash2, X } from 'lucide-react';
import { canRemoveFile, DRIVE_VIDEO_SECONDS, limaTime, type DispatchDesk, type DispatchPlace, type DispatchFile, type PendingUpload, type PlantDispatch } from '@lilachat/shared';
import { shootOrPick } from '../../chat/camera/cameraRequests';
import { Overlay } from '../../ui/Overlay';
import { uploadOf } from './dispatchApi';
import { FIELD, MAIN_BUTTON } from './dispatchPieces';

const TILE = 'relative block aspect-square w-full overflow-hidden rounded-[22px] bg-surface';

/** The browser's own file dialog, for the gallery and for a computer. */
export function pickFiles(options: { accept: string; multiple?: boolean }, onFiles: (files: File[]) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = options.accept;
  input.multiple = options.multiple === true;
  input.onchange = () => onFiles([...(input.files ?? [])]);
  input.click();
}

export function shootEvidence(desk: DispatchDesk, place: DispatchPlace, thermometer: boolean): void {
  const send = (file: File) => void desk.upload(uploadOf(place, file, thermometer));
  const ask = thermometer ? { title: 'Foto del termómetro' } : { title: 'Evidencia del despacho', video: { maxSeconds: DRIVE_VIDEO_SECONDS } };
  shootOrPick(ask, {}, () => pickFiles({ accept: thermometer ? 'image/*' : 'image/*,video/*' }, (files) => files.forEach(send)), send);
}

function PendingTile({ desk, upload }: { desk: DispatchDesk; upload: PendingUpload }) {
  return (
    <span className="block">
      <span className={TILE}>
        {upload.kind === 'video' ? <video src={upload.preview} muted className="h-full w-full object-cover opacity-50" /> : <img src={upload.preview} alt="" className="h-full w-full object-cover opacity-50" />}
        {upload.failed
          ? <button type="button" data-testid="reintentar-subida" onClick={() => void desk.retryUpload(upload.id)} className="absolute inset-0 grid place-items-center bg-black/55 p-2 text-center text-[13px] font-bold text-white">Reintentar</button>
          : <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs font-bold text-white">Subiendo…</span>}
        {upload.failed ? <button type="button" aria-label="Descartar" onClick={() => desk.discardUpload(upload.id)} className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-white"><X size={18} /></button> : null}
      </span>
      {upload.failed ? <span className="mt-1 block text-[12px] leading-4 text-error">{upload.failed}</span> : null}
    </span>
  );
}

function Viewer(props: { desk: DispatchDesk; dispatch: PlantDispatch; files: DispatchFile[]; at: number; onMove: (at: number) => void; onClose: () => void; canWrite: boolean }) {
  const { desk, dispatch, files, at } = props;
  const file = files[at];
  const [asking, setAsking] = useState<'remove' | 'rename' | null>(null);
  const [name, setName] = useState('');
  if (!file) return null;
  const action = 'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[13px] font-semibold disabled:opacity-40';
  const what = file.kind === 'video' ? 'este video' : 'esta foto';
  return (
    <div role="dialog" aria-label={file.name} data-testid="visor-evidencia" className="oneui-viewer-in fixed inset-0 z-40 flex flex-col bg-black text-white">
      <header className="flex items-center px-2 pb-2 pt-3"><button type="button" aria-label="Cerrar" onClick={props.onClose} className="grid h-11 w-11 place-items-center"><X size={22} /></button>
        <span className="min-w-0 flex-1 text-center"><b className="block truncate">{file.name}</b><small className="opacity-70">{file.takenAt ? `${limaTime(file.takenAt)} · ` : ''}{at + 1} de {files.length}</small></span><span className="w-11" /></header>
      <div className="grid min-h-0 flex-1 place-items-center">{file.kind === 'video' ? <video key={file.id} src={file.url} controls playsInline className="max-h-full max-w-full" /> : <img src={file.url} alt={file.name} className="max-h-full max-w-full object-contain" />}</div>
      <div className="flex gap-2 overflow-x-auto p-3">{files.map((one, index) => <button key={one.id} type="button" aria-label={`Ver ${one.name}`} onClick={() => props.onMove(index)} className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl ${index === at ? 'ring-2 ring-white' : 'opacity-60'}`}><img src={one.thumbUrl} alt="" className="h-full w-full object-cover" /></button>)}</div>
      <div className="flex pb-[calc(10px+env(safe-area-inset-bottom))]">
        <a href={file.downloadUrl} download={file.name} className={action}><Download size={20} />Descargar</a>
        {props.canWrite ? <button type="button" onClick={() => (setName(file.name), setAsking('rename'))} className={action}><Pencil size={20} />Renombrar</button> : null}
        {props.canWrite ? <button type="button" data-testid="visor-eliminar" disabled={!canRemoveFile(dispatch, files)} onClick={() => setAsking('remove')} className={action}><Trash2 size={20} />Eliminar</button> : null}
      </div>
      {asking === 'remove' ? (
        <Overlay look="sheet" title={`¿Eliminar ${what}?`} onClose={() => setAsking(null)}>
          <p className="px-2 pb-4 text-[15px] text-on-surface-variant">Se quita del despacho. Podrás deshacerlo enseguida.</p>
          <button type="button" data-testid="confirmar-eliminar" onClick={() => (setAsking(null), props.onClose(), void desk.removeFile(file))} className="min-h-[56px] w-full rounded-full bg-error text-[16px] font-bold text-background">Eliminar</button>
        </Overlay>
      ) : null}
      {asking === 'rename' ? (
        <Overlay look="sheet" title="Renombrar" onClose={() => setAsking(null)}>
          <input autoFocus aria-label="Nombre" maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className={`${FIELD} mb-3`} />
          <button type="button" disabled={!name.trim()} onClick={() => (setAsking(null), void desk.renameFile(file.id, name))} className={MAIN_BUTTON}>Guardar</button>
        </Overlay>
      ) : null}
    </div>
  );
}

/** The unit's photos and videos: each with its ×, what is going up beside them, and the two ways to add (prototype `evid`). */
export function EvidenceGrid({ desk, place, dispatch, canWrite }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const add = `${TILE} flex flex-col items-center justify-center gap-1.5 text-[14px] font-bold text-primary`;
  return (
    <section>
      <h3 className="px-2.5 pb-2 text-[13px] font-bold text-on-surface-variant">Evidencias · {dispatch.evidenceCount}</h3>
      <div className="grid grid-cols-3 gap-2" data-testid="evidencias">
        {files.map((file, index) => (
          <span key={file.id} className={TILE}>
            <button type="button" aria-label={`Ver ${file.name}`} data-testid={`evidencia-${file.id}`} onClick={() => setViewing(index)} className="block h-full w-full"><img src={file.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
              {file.kind === 'video' ? <span className="absolute inset-0 grid place-items-center"><Play size={26} className="rounded-full bg-black/55 p-1 text-white" /></span> : null}
              {file.takenAt ? <small className="absolute bottom-1.5 left-2 rounded-full bg-black/55 px-2 text-[12px] font-semibold text-white">{limaTime(file.takenAt)}</small> : null}
            </button>
            {canWrite && canRemoveFile(dispatch, files) ? <button type="button" aria-label={`Quitar ${file.name}`} data-testid={`quitar-${file.id}`} disabled={Boolean(desk.state.busy)} onClick={() => void desk.removeFile(file)} className="absolute right-0 top-0 grid h-11 w-11 place-items-center"><span className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X size={16} /></span></button> : null}
          </span>
        ))}
        {uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} />)}
        {canWrite ? <button type="button" data-testid="tomar-foto" onClick={() => shootEvidence(desk, place, false)} className={add}><Camera size={26} />Tomar foto</button> : null}
        {canWrite ? <button type="button" data-testid="elegir-de-galeria" onClick={() => pickFiles({ accept: 'image/*,video/*', multiple: true }, (picked) => picked.forEach((file) => void desk.upload(uploadOf(place, file, false))))} className={add}><ImagePlus size={26} />Galería</button> : null}
      </div>
      {viewing === null ? null : <Viewer desk={desk} dispatch={dispatch} files={files} at={Math.min(viewing, files.length - 1)} onMove={setViewing} onClose={() => setViewing(null)} canWrite={canWrite} />}
    </section>
  );
}
