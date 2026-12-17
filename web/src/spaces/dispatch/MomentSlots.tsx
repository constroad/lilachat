import { useState } from 'react';
import { Camera, ImagePlus, Play, Thermometer } from 'lucide-react';
import { canRemoveFile, limaTime, momentsLeftLine, shotMomentOf, slotsOf, type DispatchDesk, type DispatchFile, type DispatchPlace, type MomentSlot, type PlantDispatch } from '@lilachat/shared';
import { MomentsLeft } from './dispatchPieces';
import { measureTemperature, pickEvidence, shootEvidence } from './evidenceCamera';
import { EvidenceViewer, FileTile, PendingTile } from './EvidenceViewer';

const BOX = 'relative block aspect-square w-full overflow-hidden rounded-[22px] bg-surface';

type SlotProps = { slot: MomentSlot; canWrite: boolean; temperature: number | null; onTake: () => void; onOpen: (at: number) => void };
const lineOf = ({ slot, canWrite, temperature }: SlotProps): string => {
  const last = slot.files.at(-1)?.file;
  if (slot.key === 'temperature' && temperature !== null) return last ? (canWrite ? 'Corregir' : 'Con foto') : 'A mano';
  if (slot.key === 'other' || !last) return canWrite ? slot.empty : 'Sin foto';
  return slot.files.length > 1 ? `${slot.files.length} fotos` : last.takenAt ? limaTime(last.takenAt) : 'Lista';
};

/** Removing lives in the viewer: at this size a corner button covers the middle of the photo. A moment with its newest photo, or what goes there: the whole square is the button. */
function Slot(props: SlotProps) {
  const { slot, canWrite, temperature, onTake, onOpen } = props;
  const measured = slot.key === 'temperature';
  const last = slot.key === 'other' && canWrite ? undefined : slot.files.at(-1);
  const Icon = measured ? Thermometer : slot.key === 'other' ? ImagePlus : Camera;
  return (
    <div data-testid={`lugar-${slot.key}`} className="min-w-0 text-center">
      <span className={BOX}>
        {last ? (
          <button type="button" data-testid={`ver-${slot.key}`} aria-label={measured ? `Temperatura, ${temperature ?? 'sin número'} grados` : `Ver ${slot.title.toLowerCase()}`} onClick={() => onOpen(last.at)} className="block h-full w-full">
            <img src={last.file.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
            {last.file.kind === 'video' ? <span className="absolute inset-0 grid place-items-center"><Play size={26} className="rounded-full bg-black/55 p-1 text-white" /></span> : null}
            {measured && temperature !== null ? <b className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-[16px] text-white">{temperature}°</b> : null}
          </button>
        ) : (
          <button type="button" data-testid={slot.key === 'other' ? 'elegir-de-galeria' : `tomar-${slot.key}`} aria-label={slot.key === 'other' ? 'Elegir de la galería' : `Foto de ${slot.title.toLowerCase()}`} disabled={!canWrite} onClick={onTake} className="grid h-full w-full place-items-center text-primary">
            {measured && temperature !== null ? <b className="text-[22px] text-on-surface">{temperature}°</b> : <Icon size={28} />}
          </button>
        )}
      </span>
      <b className="mt-1.5 block truncate text-[13px] tracking-tight">{slot.title}</b>
      <small className="block truncate text-[12px] text-on-surface-variant">{lineOf(props)}</small>
    </div>
  );
}

/** The truck's photos and videos, the four moments in one row (José 17/12). What is left is said and stops nothing. */
export function MomentSlots({ desk, place, dispatch, canWrite, onSheet }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; /** On a computer, which has no camera at hand. */ onSheet: () => void }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const slots = slotsOf(files, uploads);
  const others = slots.find((slot) => slot.key === 'other')!;
  const left = canWrite ? momentsLeftLine(dispatch, uploads) : null;
  const removable = canWrite && canRemoveFile(dispatch, files);
  const measure = (picture?: string) => measureTemperature(desk, place, { saved: dispatch.temperature, ...(picture ? { picture } : {}) }, onSheet);
  const take = (key: MomentSlot['key']) => (key === 'temperature' ? measure() : key === 'other' ? pickEvidence(desk, place, 'other') : shootEvidence(desk, place, key));
  const open = (key: MomentSlot['key'], at: number) => (key === 'temperature' && canWrite ? measure(files[at]?.url) : setViewing(at));
  const slotOf = (slot: MomentSlot) => {
    const going = slot.key === 'other' ? undefined : slot.uploads.at(-1);
    if (going) return <PendingTile key={slot.key} desk={desk} upload={going} title={slot.title} />;
    return <Slot key={slot.key} slot={slot} canWrite={canWrite} temperature={dispatch.temperature} onTake={() => take(slot.key)} onOpen={(at) => open(slot.key, at)} />;
  };
  const another = (file: DispatchFile) => {
    const moment = shotMomentOf(file);
    if (moment) shootEvidence(desk, place, moment);
  };
  return (
    <section className="space-y-2.5">
      <h3 className="px-2.5 text-[13px] font-bold text-on-surface-variant">Fotos y videos · {dispatch.evidenceCount}</h3>
      <div className="grid grid-cols-4 gap-2" data-testid="evidencias">{slots.map(slotOf)}</div>
      {canWrite && others.files.length + others.uploads.length ? (
        <div className="grid grid-cols-3 gap-2" data-testid="otras-fotos">
          {others.files.map(({ file, at }) => <FileTile key={file.id} file={file} desk={desk} onOpen={() => setViewing(at)} removable={removable} />)}
          {others.uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} />)}
        </div>
      ) : null}
      {left ? <MomentsLeft text={left} /> : null}
      {viewing === null || !files.length ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} onMove={setViewing} onClose={() => setViewing(null)} canWrite={canWrite} onAnother={(at) => files[at] && another(files[at])} />}
    </section>
  );
}
