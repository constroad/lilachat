import { useState } from 'react';
import { Camera, ImagePlus, Play, Plus, Thermometer, X } from 'lucide-react';
import { canRemoveFile, limaTime, momentsLeftLine, slotsOf, type DispatchDesk, type DispatchPlace, type MomentSlot, type PlantDispatch, type ShotMoment } from '@lilachat/shared';
import { MomentsLeft } from './dispatchPieces';
import { measureTemperature, pickEvidence, shootEvidence } from './evidenceCamera';
import { EvidenceViewer, FileTile, PendingTile } from './EvidenceViewer';

const SLOT = 'relative block h-[150px] w-full overflow-hidden rounded-[26px] bg-surface text-left';
const DISC = 'grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white';
const CORNER = 'absolute grid h-12 w-12 place-items-center';

type SlotProps = { slot: MomentSlot; desk: DispatchDesk; canWrite: boolean; removable: boolean; temperature: number | null; onTake: () => void; onOpen: (at: number) => void };

/** Nothing yet: what goes here and, for who writes, the whole tile opens the camera. A temperature by hand shows its number. */
function EmptySlot({ slot, canWrite, temperature, onTake }: SlotProps) {
  const measured = slot.key === 'temperature';
  const byHand = measured && temperature !== null;
  const Icon = measured ? Thermometer : Camera;
  return (
    <button type="button" data-testid={`lugar-${slot.key}`} disabled={!canWrite} onClick={onTake} className={`${SLOT} flex flex-col justify-between p-3.5`}>
      <span className="grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary"><Icon size={22} /></span>
      <span><b className={`block ${byHand ? 'text-[26px] leading-tight' : 'text-[16px]'}`}>{byHand ? `${temperature} °C` : slot.title}</b><small className="block truncate text-[13px] text-on-surface-variant">{byHand ? 'A mano, sin foto' : canWrite ? slot.empty : 'Sin foto'}</small></span>
    </button>
  );
}

/** The newest one of its moment, with how many there are; «+» takes another, the thermometer is corrected over its photo. */
function FilledSlot({ slot, desk, canWrite, removable, temperature, onTake, onOpen }: SlotProps) {
  const { file, at } = slot.files.at(-1)!;
  const measured = slot.key === 'temperature';
  const line = measured && canWrite ? 'Toca para corregir' : [file.takenAt ? limaTime(file.takenAt) : '', slot.files.length > 1 ? `${slot.files.length} fotos` : ''].filter(Boolean).join(' · ');
  return (
    <span data-testid={`lugar-${slot.key}`} className={SLOT}>
      <button type="button" data-testid={`ver-${slot.key}`} aria-label={measured ? `Temperatura, ${temperature ?? 'sin número'} grados. Toca para corregir` : `Ver ${slot.title.toLowerCase()}`} onClick={() => onOpen(at)} className="block h-full w-full">
        <img src={file.thumbUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        {file.kind === 'video' ? <span className="absolute inset-0 grid place-items-center"><Play size={30} className="rounded-full bg-black/55 p-1.5 text-white" /></span> : null}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3.5 pb-2.5 pt-8 text-left text-white"><b className={`block ${measured ? 'text-[24px] leading-tight' : 'text-[16px]'}`}>{measured && temperature !== null ? `${temperature} °C` : slot.title}</b><small className="block truncate text-[13px]">{line}</small></span>
      </button>
      {removable && !measured ? <button type="button" data-testid={`quitar-${slot.key}`} aria-label={`Quitar ${slot.title.toLowerCase()}`} disabled={Boolean(desk.state.busy)} onClick={() => void desk.removeFile(file)} className={`${CORNER} right-0 top-0`}><span className={DISC}><X size={18} /></span></button> : null}
      {canWrite && !measured ? <button type="button" data-testid={`otra-${slot.key}`} aria-label={`Otra foto de ${slot.title.toLowerCase()}`} onClick={onTake} className={`${CORNER} bottom-0.5 right-0.5`}><span className={DISC}><Plus size={20} /></span></button> : null}
    </span>
  );
}

/** «Otras»: the two ways to add, in sight (José 17/12: the gallery inside the camera was not found). */
function OthersSlot({ onShoot, onPick }: { onShoot: () => void; onPick: () => void }) {
  const row = 'flex min-h-0 flex-1 items-center gap-2.5 px-3.5 text-[15px] font-bold text-primary';
  return (
    <div data-testid="lugar-other" className={`${SLOT} flex flex-col`}>
      <b className="px-3.5 pt-3 text-[16px]">Otras</b>
      <button type="button" data-testid="tomar-foto" onClick={onShoot} className={row}><Camera size={22} />Cámara</button>
      <button type="button" data-testid="elegir-de-galeria" onClick={onPick} className={`${row} border-t border-outline/15`}><ImagePlus size={22} />Galería</button>
    </div>
  );
}

/** The truck's photos and videos, each in its moment, two by two on any screen (José 17/12). What is left is said and stops nothing. */
export function MomentSlots({ desk, place, dispatch, canWrite, onSheet }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; /** On a computer, which has no camera at hand. */ onSheet: () => void }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const slots = slotsOf(files, uploads);
  const others = slots.find((slot) => slot.key === 'other')!;
  const left = canWrite ? momentsLeftLine(dispatch, uploads) : null;
  const removable = canWrite && canRemoveFile(dispatch, files);
  const measure = (picture?: string) => measureTemperature(desk, place, { saved: dispatch.temperature, ...(picture ? { picture } : {}) }, onSheet);
  const slotOf = (slot: MomentSlot) => {
    if (slot.key === 'other' && canWrite) return <OthersSlot key="other" onShoot={() => shootEvidence(desk, place, 'other')} onPick={() => pickEvidence(desk, place, 'other')} />;
    const going = slot.uploads.at(-1);
    if (going) return <PendingTile key={slot.key} desk={desk} upload={going} shape={SLOT} title={slot.title} />;
    const measured = slot.key === 'temperature';
    const shared: SlotProps = { slot, desk, canWrite, removable, temperature: dispatch.temperature, onTake: () => (measured ? measure() : shootEvidence(desk, place, slot.key as ShotMoment)), onOpen: (at) => (measured && canWrite ? measure(files[at]?.url) : setViewing(at)) };
    return slot.files.length ? <FilledSlot key={slot.key} {...shared} /> : <EmptySlot key={slot.key} {...shared} />;
  };
  return (
    <section className="space-y-2.5">
      <h3 className="px-2.5 text-[13px] font-bold text-on-surface-variant">Fotos y videos · {dispatch.evidenceCount}</h3>
      <div className="grid grid-cols-2 gap-2.5" data-testid="evidencias">{slots.map(slotOf)}</div>
      {canWrite && others.files.length + others.uploads.length ? (
        <div className="grid grid-cols-3 gap-2" data-testid="otras-fotos">
          {others.files.map(({ file, at }) => <FileTile key={file.id} file={file} desk={desk} onOpen={() => setViewing(at)} removable={removable} />)}
          {others.uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} />)}
        </div>
      ) : null}
      {left ? <MomentsLeft text={left} /> : null}
      {viewing === null || !files.length ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} onMove={setViewing} onClose={() => setViewing(null)} canWrite={canWrite} />}
    </section>
  );
}
