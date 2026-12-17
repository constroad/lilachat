import { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { Camera, ImagePlus, Play, Plus, Thermometer, X } from 'lucide-react-native';
import { canRemoveFile, limaTime, momentsLeftLine, slotsOf, type DispatchDesk, type DispatchPlace, type MomentSlot, type PlantDispatch, type ShotMoment } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { measureTemperature, pickEvidence, shootEvidence } from './dispatchApi';
import { MomentsLeft, MUTED } from './dispatchPieces';
import { EvidenceViewer } from './EvidenceViewer';
import { FileTile, PendingTile, TILE_GAP, tileSize } from './FileTiles';

const SLOT_GAP = 10;
const SLOT_HEIGHT = 150;
const FILL = { width: '100%' as const, height: '100%' as const };
const ROUND = 'absolute h-12 w-12 items-center justify-center';
const DISC = 'h-9 w-9 items-center justify-center rounded-full bg-black/60';

type GridProps = { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; /** Without the camera's permission the number is still written. */ onByHand: () => void };
type SlotProps = { slot: MomentSlot; desk: DispatchDesk; width: number; canWrite: boolean; removable: boolean; temperature: number | null; onTake: () => void; onOpen: (at: number) => void };

/** Nothing yet: what goes here and, for who writes, the whole tile opens the camera. A temperature by hand shows its number. */
function EmptySlot({ slot, width, canWrite, temperature, onTake }: SlotProps) {
  const colors = useColores();
  const Icon = slot.key === 'temperature' ? Thermometer : Camera;
  const byHand = slot.key === 'temperature' && temperature !== null;
  return (
    <Pressable testID={`lugar-${slot.key}`} accessibilityRole="button" accessibilityLabel={byHand ? `Temperatura, ${temperature} grados, sin foto` : `Foto de ${slot.title.toLowerCase()}`} disabled={!canWrite} onPress={onTake} style={{ width, height: SLOT_HEIGHT }} className="justify-between rounded-[26px] bg-surface p-3.5">
      <View className="h-11 w-11 items-center justify-center rounded-full bg-primary/10"><Icon size={22} color={colors.primary} /></View>
      <View><Text className={`font-bold text-on-surface ${byHand ? 'text-[26px]' : 'text-[16px]'}`}>{byHand ? `${temperature} °C` : slot.title}</Text><Text numberOfLines={1} className={`text-[13px] ${MUTED}`}>{byHand ? 'A mano, sin foto' : canWrite ? slot.empty : 'Sin foto'}</Text></View>
    </Pressable>
  );
}

/** The newest one of its moment, with how many there are; «+» takes another, the thermometer is corrected over its photo. */
function FilledSlot({ slot, desk, width, canWrite, removable, temperature, onTake, onOpen }: SlotProps) {
  const { file, at } = slot.files.at(-1)!;
  const measured = slot.key === 'temperature';
  return (
    <View testID={`lugar-${slot.key}`} style={{ width, height: SLOT_HEIGHT }} className="overflow-hidden rounded-[26px] bg-surface">
      <Pressable testID={`ver-${slot.key}`} accessibilityLabel={measured ? `Temperatura, ${temperature ?? 'sin número'} grados. Toca para corregir` : `Ver ${slot.title.toLowerCase()}`} onPress={() => onOpen(at)} style={FILL}>
        <Image source={{ uri: file.thumbUrl }} style={FILL} contentFit="cover" recyclingKey={file.id} />
        {file.kind === 'video' ? <View className="absolute inset-0 items-center justify-center"><View className="rounded-full bg-black/55 p-2"><Play size={22} color="white" /></View></View> : null}
        <View className="absolute inset-x-0 bottom-0 bg-black/50 px-3.5 py-2">
          <Text className="text-[16px] font-bold" style={{ color: 'white' }}>{measured && temperature !== null ? `${temperature} °C` : slot.title}</Text>
          <Text numberOfLines={1} className="text-[13px]" style={{ color: 'white' }}>{measured && canWrite ? 'Toca para corregir' : [file.takenAt ? limaTime(file.takenAt) : '', slot.files.length > 1 ? `${slot.files.length} fotos` : ''].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>
      {removable && !measured ? <Pressable testID={`quitar-${slot.key}`} accessibilityLabel={`Quitar ${slot.title.toLowerCase()}`} disabled={Boolean(desk.state.busy)} onPress={() => void desk.removeFile(file)} className={`${ROUND} right-0 top-0`}><View className={DISC}><X size={18} color="white" /></View></Pressable> : null}
      {canWrite && !measured ? <Pressable testID={`otra-${slot.key}`} accessibilityLabel={`Otra foto de ${slot.title.toLowerCase()}`} onPress={onTake} className={`${ROUND} bottom-0.5 right-0.5`}><View className={DISC}><Plus size={20} color="white" /></View></Pressable> : null}
    </View>
  );
}

/** «Otras»: the two ways to add, in sight (José 17/12: the gallery inside the camera was not found). */
function OthersSlot({ width, onShoot, onPick }: { width: number; onShoot: () => void; onPick: () => void }) {
  const colors = useColores();
  const row = 'flex-1 flex-row items-center gap-2.5 px-3.5';
  return (
    <View testID="lugar-other" style={{ width, height: SLOT_HEIGHT }} className="overflow-hidden rounded-[26px] bg-surface">
      <Text className="px-3.5 pt-3 text-[16px] font-bold text-on-surface">Otras</Text>
      <Pressable testID="tomar-foto" accessibilityRole="button" onPress={onShoot} className={row}><Camera size={22} color={colors.primary} /><Text className="text-[15px] font-bold text-primary">Cámara</Text></Pressable>
      <Pressable testID="elegir-de-galeria" accessibilityRole="button" onPress={onPick} className={`${row} border-t border-outline/15`}><ImagePlus size={22} color={colors.primary} /><Text className="text-[15px] font-bold text-primary">Galería</Text></Pressable>
    </View>
  );
}

/** The truck's photos and videos, each in its moment, two by two on any screen (José 17/12). What is left is said and stops nothing. */
export function MomentSlots({ desk, place, dispatch, canWrite, onByHand }: GridProps) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const slots = slotsOf(files, uploads);
  const others = slots.find((slot) => slot.key === 'other')!;
  const left = canWrite ? momentsLeftLine(dispatch, uploads) : null;
  const removable = canWrite && canRemoveFile(dispatch, files);
  const half = Math.floor((width - SLOT_GAP) / 2);
  const size = tileSize(width);
  const measure = (picture?: string) => void measureTemperature(desk, place, dispatch.temperature, picture).then((allowed) => allowed || onByHand());
  const slotOf = (slot: MomentSlot) => {
    const going = slot.uploads.at(-1);
    if (going) return <PendingTile key={slot.key} desk={desk} upload={going} size={half} height={SLOT_HEIGHT} title={slot.title} />;
    if (slot.key === 'other' && canWrite) return <OthersSlot key="other" width={half} onShoot={() => void shootEvidence(desk, place, 'other')} onPick={() => void pickEvidence(desk, place, 'other')} />;
    const measured = slot.key === 'temperature';
    const shared: SlotProps = { slot, desk, width: half, canWrite, removable, temperature: dispatch.temperature, onTake: () => (measured ? measure() : void shootEvidence(desk, place, slot.key as ShotMoment)), onOpen: (at) => (measured && canWrite ? measure(files[at]?.url) : setViewing(at)) };
    return slot.files.length ? <FilledSlot key={slot.key} {...shared} /> : <EmptySlot key={slot.key} {...shared} />;
  };
  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} className="gap-2.5">
      <Text className={`px-2.5 text-[13px] font-bold ${MUTED}`}>Fotos y videos · {dispatch.evidenceCount}</Text>
      {width ? <View testID="evidencias" className="flex-row flex-wrap" style={{ gap: SLOT_GAP }}>{slots.map((slot) => slotOf(slot.key === 'other' && canWrite ? { ...slot, uploads: [] } : slot))}</View> : null}
      {canWrite && width && others.files.length + others.uploads.length ? (
        <View testID="otras-fotos" className="flex-row flex-wrap" style={{ gap: TILE_GAP }}>
          {others.files.map(({ file, at }, index) => <FileTile key={file.id} file={file} at={index + 1} size={size} desk={desk} removable={removable} onOpen={() => setViewing(at)} />)}
          {others.uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} size={size} />)}
        </View>
      ) : null}
      {left ? <MomentsLeft text={left} /> : null}
      {viewing === null || !files.length ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} canWrite={canWrite} onMove={setViewing} onClose={() => setViewing(null)} />}
    </View>
  );
}
