import { useState } from 'react';
import { Download, Pencil, Play, Trash2, X } from 'lucide-react';
import { limaTime, type DispatchDesk, type LabFile, type PendingUpload } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { FIELD, MAIN_BUTTON } from './dispatchPieces';

export const TILE = 'relative block aspect-square w-full overflow-hidden rounded-[22px] bg-surface';

/** A photo or a video already in Portal, with its × when it can go. */
export function FileTile({ file, desk, removable, onOpen }: { file: LabFile; desk: DispatchDesk; removable: boolean; onOpen: () => void }) {
  return (
    <span className={TILE}>
      <button type="button" aria-label={`Ver ${file.name}`} data-testid={`evidencia-${file.id}`} onClick={onOpen} className="block h-full w-full"><img src={file.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        {file.kind === 'video' ? <span className="absolute inset-0 grid place-items-center"><Play size={26} className="rounded-full bg-black/55 p-1 text-white" /></span> : null}
        {file.takenAt ? <small className="absolute bottom-1.5 left-2 rounded-full bg-black/55 px-2 text-[12px] font-semibold text-white">{limaTime(file.takenAt)}</small> : null}
      </button>
      {removable ? <button type="button" aria-label={`Quitar ${file.name}`} data-testid={`quitar-${file.id}`} disabled={Boolean(desk.state.busy)} onClick={() => void desk.removeFile(file)} className="absolute right-0 top-0 grid h-11 w-11 place-items-center"><span className="grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><X size={16} /></span></button> : null}
    </span>
  );
}

export function PendingTile({ desk, upload }: { desk: DispatchDesk; upload: PendingUpload }) {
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

/** One photo or video at full size (prototype `ver`): download, rename, remove. */
export function EvidenceViewer(props: { desk: DispatchDesk; canRemove: boolean; files: LabFile[]; at: number; onMove: (at: number) => void; onClose: () => void; canWrite: boolean }) {
  const { desk, files, at } = props;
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
        {props.canWrite ? <button type="button" data-testid="visor-eliminar" disabled={!props.canRemove} onClick={() => setAsking('remove')} className={action}><Trash2 size={20} />Eliminar</button> : null}
      </div>
      {asking === 'remove' ? (
        <Overlay look="sheet" title={`¿Eliminar ${what}?`} onClose={() => setAsking(null)}>
          <p className="px-2 pb-4 text-[15px] text-on-surface-variant">Se quita de aquí. Podrás deshacerlo enseguida.</p>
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
