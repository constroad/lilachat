import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { Camera, ImagePlus, Play, X } from 'lucide-react-native';
import { canRemoveFile, limaTime, type DispatchDesk, type DispatchPlace, type PendingUpload, type PlantDispatch } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { pickEvidence, shootEvidence } from './dispatchApi';
import { MUTED } from './dispatchPieces';
import { EvidenceViewer } from './EvidenceViewer';

const GAP = 8;
const TILE_WIDE = 150;
const FILL = { width: '100%' as const, height: '100%' as const };

function Pending({ desk, upload, size }: { desk: DispatchDesk; upload: PendingUpload; size: number }) {
  return (
    <View style={{ width: size }}>
      <View style={{ height: size }} className="overflow-hidden rounded-[22px] bg-surface">
        <Image source={{ uri: upload.preview }} style={[FILL, { opacity: 0.5 }]} contentFit="cover" />
        {upload.failed
          ? <Pressable testID="reintentar-subida" onPress={() => void desk.retryUpload(upload.id)} className="absolute inset-0 items-center justify-center bg-black/55"><Text className="text-[14px] font-bold text-white">Reintentar</Text></Pressable>
          : <View className="absolute inset-x-0 bottom-0 bg-black/60 py-1"><Text className="text-center text-[12px] font-bold text-white">{upload.ratio > 0 ? `Subiendo ${Math.round(upload.ratio * 100)} %` : 'Subiendo…'}</Text></View>}
        {upload.failed ? <Pressable accessibilityLabel="Descartar" onPress={() => desk.discardUpload(upload.id)} className="absolute right-0 top-0 h-11 w-11 items-center justify-center"><X size={18} color="white" /></Pressable> : null}
      </View>
      {upload.failed ? <Text className="mt-1 text-[12px] leading-4 text-error">{upload.failed}</Text> : null}
    </View>
  );
}

/** The unit's photos and videos: each with its ×, what is going up beside them, and the two ways to add (prototype `evid`). */
export function EvidenceGrid({ desk, place, dispatch, canWrite }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean }) {
  const colors = useColores();
  const [viewing, setViewing] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  // Three on a phone; on a tablet or turned, as many as fit at a size a finger and an eye can use.
  const columns = Math.max(3, Math.floor(width / TILE_WIDE));
  const size = width ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;
  const add = (testID: string, icon: ReactNode, label: string, onPress: () => void) => <Pressable testID={testID} onPress={onPress} style={{ width: size, height: size }} className="items-center justify-center gap-1.5 rounded-[22px] bg-surface">{icon}<Text className="text-[14px] font-bold text-primary">{label}</Text></Pressable>;
  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      <Text className={`px-2.5 pb-2 text-[13px] font-bold ${MUTED}`}>Evidencias · {dispatch.evidenceCount}</Text>
      {size ? (
        <View testID="evidencias" className="flex-row flex-wrap" style={{ gap: GAP }}>
          {files.map((file, index) => (
            <View key={file.id} style={{ width: size, height: size }} className="overflow-hidden rounded-[22px] bg-surface">
              <Pressable testID={`evidencia-${index + 1}`} accessibilityLabel={`Ver ${file.name}`} onPress={() => setViewing(index)} style={FILL}>
                <Image source={{ uri: file.thumbUrl }} style={FILL} contentFit="cover" recyclingKey={file.id} />
                {file.kind === 'video' ? <View className="absolute inset-0 items-center justify-center"><View className="rounded-full bg-black/55 p-2"><Play size={20} color="white" /></View></View> : null}
                {file.takenAt ? <View className="absolute bottom-1.5 left-2 rounded-full bg-black/55 px-2"><Text className="text-[12px] font-semibold text-white">{limaTime(file.takenAt)}</Text></View> : null}
              </Pressable>
              {canWrite && canRemoveFile(dispatch, files) ? <Pressable testID={`quitar-${index + 1}`} accessibilityLabel={`Quitar ${file.name}`} disabled={Boolean(desk.state.busy)} onPress={() => void desk.removeFile(file)} className="absolute right-0 top-0 h-12 w-12 items-center justify-center"><View className="h-7 w-7 items-center justify-center rounded-full bg-black/60"><X size={16} color="white" /></View></Pressable> : null}
            </View>
          ))}
          {uploads.map((upload) => <Pending key={upload.id} desk={desk} upload={upload} size={size} />)}
          {canWrite ? add('tomar-foto', <Camera size={26} color={colors.primary} />, 'Tomar foto', () => void shootEvidence(desk, place, false)) : null}
          {canWrite ? add('elegir-de-galeria', <ImagePlus size={26} color={colors.primary} />, 'Galería', () => void pickEvidence(desk, place)) : null}
        </View>
      ) : null}
      {viewing === null ? null : <EvidenceViewer desk={desk} dispatch={dispatch} files={files} at={Math.min(viewing, files.length - 1)} canWrite={canWrite} onMove={setViewing} onClose={() => setViewing(null)} />}
    </View>
  );
}
