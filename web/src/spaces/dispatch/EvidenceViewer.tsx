import { useRef, useState } from 'react';
import { Camera, Download, Pencil, Play, Trash2, X } from 'lucide-react';
import { limaTime, waitsForSignal, type DispatchDesk, type LabFile, type PendingUpload } from '@lilachat/shared';
import { Overlay } from '../../ui/Overlay';
import { TouchStage } from '../../media/TouchStage';
import { FIELD, MAIN_BUTTON } from './dispatchPieces';
import { useBackCloses } from '../../pwa/useBackCloses';
import { saveOnClick } from '../../media/downloadFile';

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

export function PendingTile({ desk, upload, title }: { desk: DispatchDesk; upload: PendingUpload; /** The moment it is for. */ title?: string }) {
  if (waitsForSignal(upload)) return <KeptTile upload={upload} title={title} />;
  return (
    <span className="block" data-testid="subiendo">
      <span className={TILE}>
        {upload.kind === 'video' ? <video src={upload.preview} muted className="h-full w-full object-cover opacity-50" /> : <img src={upload.preview} alt="" className="h-full w-full object-cover opacity-50" />}
        {upload.failed
          ? <button type="button" data-testid="reintentar-subida" onClick={() => void desk.retryUpload(upload.id)} className="absolute inset-0 grid place-items-center bg-black/55 p-2 text-center text-[13px] font-bold text-white">Reintentar</button>
          : <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-center text-xs font-bold text-white">Subiendo…</span>}
        {upload.failed ? <button type="button" aria-label="Descartar" onClick={() => desk.discardUpload(upload.id)} className="absolute right-0 top-0 grid h-11 w-11 place-items-center text-white"><X size={18} /></button> : null}
      </span>
      {title ? <b className="mt-1.5 block truncate text-center text-[13px] tracking-tight">{title}</b> : null}
      {upload.failed ? <span className="mt-1 block text-[12px] leading-4 text-error">{upload.failed}</span> : null}
    </span>
  );
}

/** Kept on this device without signal (E2E 17/12): it is no error, it goes by itself when the signal is back. */
function KeptTile({ upload, title }: { upload: PendingUpload; title?: string }) {
  return (
    <span className="block text-center" data-testid="guardada-sin-senal">
      <span className={TILE}>
        {upload.kind === 'video' ? <video src={upload.preview} muted className="h-full w-full object-cover opacity-60" /> : <img src={upload.preview} alt="" className="h-full w-full object-cover opacity-60" />}
        <span className="absolute inset-x-0 bottom-0 bg-black/60 py-1 text-xs font-bold text-white">Sin señal</span>
      </span>
      {title ? <b className="mt-1.5 block truncate text-[13px] tracking-tight">{title}</b> : null}
      <small className="block truncate text-[12px] text-on-surface-variant">Se sube sola</small>
    </span>
  );
}

/** One photo or video at full size (prototype `ver`): download, rename, remove. */
export function EvidenceViewer(props: { desk: DispatchDesk; canRemove: boolean; files: LabFile[]; at: number; onMove: (at: number) => void; onClose: () => void; canWrite: boolean; /** One more of the same moment. */ onAnother?: (at: number) => void }) {
  useBackCloses(true, props.onClose);
  const { desk, files, at } = props;
  const file = files[at];
  const [asking, setAsking] = useState<'remove' | 'rename' | null>(null);
  const [name, setName] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const [bare, setBare] = useState(false);
  if (!file) return null;
  const action = 'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[13px] font-semibold disabled:opacity-40';
  const bars = `relative z-10 transition-opacity duration-150 ${bare && file.kind !== 'video' ? 'pointer-events-none opacity-0' : 'opacity-[var(--viewer-fade,1)]'}`;
  const what = file.kind === 'video' ? 'este video' : 'esta foto';
  return (
    <div role="dialog" aria-label={file.name} data-testid="visor-evidencia" ref={root} className="oneui-viewer-in fixed inset-0 z-40 flex flex-col overflow-clip text-white">
      <div aria-hidden className="absolute inset-0 bg-black transition-opacity duration-100 opacity-[var(--viewer-fade,1)]" />
      <header className={`${bars} flex items-center px-2 pb-2 pt-3`}><button type="button" aria-label="Cerrar" onClick={props.onClose} className="grid h-11 w-11 place-items-center"><X size={22} /></button>
        <span className="min-w-0 flex-1 text-center"><b className="block truncate">{file.name}</b><small className="opacity-70">{file.takenAt ? `${limaTime(file.takenAt)} · ` : ''}{at + 1} de {files.length}</small></span><span className="w-11" /></header>
      <div className="relative min-h-0 flex-1">
        <TouchStage at={at} total={files.length} onMove={props.onMove} onClose={props.onClose} onTap={() => setBare((before) => !before)} zooms={file.kind !== 'video'} root={root} preview={(index) => <img src={files[index]?.thumbUrl} alt="" className="h-full w-full object-contain" />}>
          {file.kind === 'video' ? <video key={file.id} src={file.url} controls playsInline className="h-full w-full object-contain" /> : <img key={file.id} src={file.url} alt={file.name} className="h-full w-full object-contain" />}
        </TouchStage>
      </div>
      <div className={`${bars} flex gap-2 overflow-x-auto p-3`}>{files.map((one, index) => <button key={one.id} type="button" aria-label={`Ver ${one.name}`} onClick={() => props.onMove(index)} className={`h-12 w-12 shrink-0 overflow-hidden rounded-xl ${index === at ? 'ring-2 ring-white' : 'opacity-60'}`}><img src={one.thumbUrl} alt="" className="h-full w-full object-cover" /></button>)}</div>
      <div className={`${bars} flex pb-[calc(10px+env(safe-area-inset-bottom))]`}>
        <a data-testid="visor-descargar" href={file.downloadUrl} download={file.name} onClick={saveOnClick(file.downloadUrl, file.name)} className={action}><Download size={20} />Descargar</a>
        {props.canWrite && props.onAnother ? <button type="button" data-testid="visor-otra" onClick={() => (props.onClose(), props.onAnother?.(at))} className={action}><Camera size={20} />Tomar otra</button> : null}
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
