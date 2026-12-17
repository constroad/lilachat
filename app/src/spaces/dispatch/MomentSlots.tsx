import { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { Camera, ImagePlus, Play, Thermometer } from 'lucide-react-native';
import { canRemoveFile, limaTime, momentsLeftLine, shotMomentOf, slotsOf, type DispatchDesk, type DispatchFile, type DispatchPlace, type MomentSlot, type PlantDispatch } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { measureTemperature, pickEvidence, shootEvidence } from './dispatchApi';
import { MomentsLeft, MUTED } from './dispatchPieces';
import { EvidenceViewer } from './EvidenceViewer';
import { FileTile, PendingTile, TILE_GAP, tileSize } from './FileTiles';

const IN_ROW = 4;
/** Turned or on a tablet the row is wide: the squares stop growing so the list below stays in sight. */
const SLOT_MAX = 140;
const FILL = { width: '100%' as const, height: '100%' as const };

type GridProps = { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean; /** Without the camera's permission the number is still written. */ onByHand: () => void };
type SlotProps = { slot: MomentSlot; size: number; canWrite: boolean; temperature: number | null; onTake: () => void; onOpen: (at: number) => void };
const lineOf = ({ slot, canWrite, temperature }: SlotProps): string => {
  const last = slot.files.at(-1)?.file;
  if (slot.key === 'temperature' && temperature !== null) return last ? (canWrite ? 'Corregir' : 'Con foto') : 'A mano';
  if (slot.key === 'other' || !last) return canWrite ? slot.empty : 'Sin foto';
  return slot.files.length > 1 ? `${slot.files.length} fotos` : last.takenAt ? limaTime(last.takenAt) : 'Lista';
};

/** Nothing there yet: the whole square takes it. A temperature by hand shows its number. */
function EmptyBox({ slot, canWrite, temperature, onTake }: SlotProps) {
  const colors = useColores();
  const Icon = slot.key === 'temperature' ? Thermometer : slot.key === 'other' ? ImagePlus : Camera;
  return (
    <Pressable testID={slot.key === 'other' ? 'elegir-de-galeria' : `tomar-${slot.key}`} accessibilityRole="button" accessibilityLabel={slot.key === 'other' ? 'Elegir de la galería' : `Foto de ${slot.title.toLowerCase()}`} disabled={!canWrite} onPress={onTake} style={FILL} className="items-center justify-center">
      {slot.key === 'temperature' && temperature !== null ? <Text maxFontSizeMultiplier={1.1} className="text-[22px] font-bold text-on-surface">{temperature}°</Text> : <Icon size={28} color={colors.primary} />}
    </Pressable>
  );
}

/** Removing lives in the viewer: at this size a corner button covers the middle of the photo. A moment with its newest photo, or what goes there. */
function Slot(props: SlotProps) {
  const { slot, size, canWrite, temperature, onOpen } = props;
  const measured = slot.key === 'temperature';
  const last = slot.key === 'other' && canWrite ? undefined : slot.files.at(-1);
  return (
    <View testID={`lugar-${slot.key}`} style={{ width: size }}>
      <View style={{ height: size }} className="overflow-hidden rounded-[22px] bg-surface">
        {last ? (
          <Pressable testID={`ver-${slot.key}`} accessibilityLabel={measured ? `Temperatura, ${temperature ?? 'sin número'} grados` : `Ver ${slot.title.toLowerCase()}`} onPress={() => onOpen(last.at)} style={FILL}>
            <Image source={{ uri: last.file.thumbUrl }} style={FILL} contentFit="cover" recyclingKey={last.file.id} />
            {last.file.kind === 'video' ? <View className="absolute inset-0 items-center justify-center"><View className="rounded-full bg-black/55 p-2"><Play size={18} color="white" /></View></View> : null}
            {measured && temperature !== null ? <View className="absolute inset-x-0 bottom-0 items-center bg-black/60 py-0.5"><Text maxFontSizeMultiplier={1.1} className="text-[16px] font-bold" style={{ color: 'white' }}>{temperature}°</Text></View> : null}
          </Pressable>
        ) : <EmptyBox {...props} />}
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="mt-1.5 text-center text-[13px] font-bold text-on-surface">{slot.title}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className={`text-center text-[12px] ${MUTED}`}>{lineOf(props)}</Text>
    </View>
  );
}

/** The truck's photos and videos, the four moments in one row (José 17/12). What is left is said and stops nothing. */
export function MomentSlots({ desk, place, dispatch, canWrite, onByHand }: GridProps) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const slots = slotsOf(files, uploads);
  const others = slots.find((slot) => slot.key === 'other')!;
  const left = canWrite ? momentsLeftLine(dispatch, uploads) : null;
  const removable = canWrite && canRemoveFile(dispatch, files);
  const quarter = Math.min(SLOT_MAX, Math.floor((width - TILE_GAP * (IN_ROW - 1)) / IN_ROW));
  const size = tileSize(width);
  const measure = (picture?: string) => void measureTemperature(desk, place, dispatch.temperature, picture).then((allowed) => allowed || onByHand());
  const take = (key: MomentSlot['key']) => (key === 'temperature' ? measure() : void (key === 'other' ? pickEvidence(desk, place, 'other') : shootEvidence(desk, place, key)));
  const open = (key: MomentSlot['key'], at: number) => (key === 'temperature' && canWrite ? measure(files[at]?.url) : setViewing(at));
  const slotOf = (slot: MomentSlot) => {
    const going = slot.key === 'other' ? undefined : slot.uploads.at(-1);
    if (going) return <PendingTile key={slot.key} desk={desk} upload={going} size={quarter} title={slot.title} />;
    return <Slot key={slot.key} slot={slot} size={quarter} canWrite={canWrite} temperature={dispatch.temperature} onTake={() => take(slot.key)} onOpen={(at) => open(slot.key, at)} />;
  };
  const another = (file: DispatchFile) => {
    const moment = shotMomentOf(file);
    if (moment) void shootEvidence(desk, place, moment);
  };
  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)} className="gap-2.5">
      <Text className={`px-2.5 text-[13px] font-bold ${MUTED}`}>Fotos y videos · {dispatch.evidenceCount}</Text>
      {width ? <View testID="evidencias" className="flex-row justify-between" style={{ gap: TILE_GAP }}>{slots.map(slotOf)}</View> : null}
      {canWrite && width && others.files.length + others.uploads.length ? (
        <View testID="otras-fotos" className="flex-row flex-wrap" style={{ gap: TILE_GAP }}>
          {others.files.map(({ file, at }, index) => <FileTile key={file.id} file={file} at={index + 1} size={size} desk={desk} removable={removable} onOpen={() => setViewing(at)} />)}
          {others.uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} size={size} />)}
        </View>
      ) : null}
      {left ? <MomentsLeft text={left} /> : null}
      {viewing === null || !files.length ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} canWrite={canWrite} onMove={setViewing} onClose={() => setViewing(null)} onAnother={(at) => files[at] && another(files[at])} />}
    </View>
  );
}
