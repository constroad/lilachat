import { useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { canRemoveFile, DRIVE_VIDEO_SECONDS, type DispatchDesk, type DispatchPlace, type PlantDispatch } from '@lilachat/shared';
import { shootOrPick } from '../../chat/camera/cameraRequests';
import { uploadOf } from './dispatchApi';
import { EvidenceViewer, FileTile, PendingTile, TILE } from './EvidenceViewer';


/** The browser's own file dialog, for the gallery and for a computer. */
export function pickFiles(options: { accept: string; multiple?: boolean }, onFiles: (files: File[]) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = options.accept;
  input.multiple = options.multiple === true;
  input.onchange = () => onFiles([...(input.files ?? [])]);
  input.click();
}

const ASKS = {
  evidence: { title: 'Evidencia del despacho', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  thermometer: { title: 'Foto del termómetro' },
  laboratory: { title: 'Fotos de laboratorio', video: { maxSeconds: DRIVE_VIDEO_SECONDS } },
  production: { title: 'Foto del inicio de producción' },
} as const;
/** Obrix's camera on a phone, the file dialog on a computer. */
export function shoot(what: Exclude<keyof typeof ASKS, 'evidence'>, onFile: (file: File) => void): void {
  const ask = ASKS[what];
  shootOrPick(ask, {}, () => pickFiles({ accept: 'video' in ask ? 'image/*,video/*' : 'image/*' }, (files) => files.slice(0, 'video' in ask ? undefined : 1).forEach(onFile)), onFile);
}
/** The camera stays open and each shot goes up by itself (José 17/12); a computer picks as many files as it wants. */
export const shootEvidence = (desk: DispatchDesk, place: DispatchPlace): void =>
  shootOrPick({ ...ASKS.evidence, burst: { onShot: (file) => desk.uploadForBurst(uploadOf(place, file, false)) } }, {}, () => pickEvidence(desk, place), () => undefined);
const pickEvidence = (desk: DispatchDesk, place: DispatchPlace): void => pickFiles({ accept: 'image/*,video/*', multiple: true }, (picked) => picked.forEach((file) => void desk.upload(uploadOf(place, file, false))));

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
        {files.map((file, index) => <FileTile key={file.id} file={file} desk={desk} onOpen={() => setViewing(index)} removable={canWrite && canRemoveFile(dispatch, files)} />)}
        {uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} />)}
        {canWrite ? <button type="button" data-testid="tomar-foto" onClick={() => shootEvidence(desk, place)} className={add}><Camera size={26} />Tomar foto</button> : null}
        {canWrite ? <button type="button" data-testid="elegir-de-galeria" onClick={() => pickEvidence(desk, place)} className={add}><ImagePlus size={26} />Galería</button> : null}
      </div>
      {viewing === null ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} onMove={setViewing} onClose={() => setViewing(null)} canWrite={canWrite} />}
    </section>
  );
}
