import { useState, type ReactNode } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { Camera, ImagePlus } from 'lucide-react-native';
import { canRemoveFile, type DispatchDesk, type DispatchPlace, type PlantDispatch } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { pickEvidence, shootEvidence } from './dispatchApi';
import { MUTED } from './dispatchPieces';
import { EvidenceViewer } from './EvidenceViewer';
import { FileTile, PendingTile, TILE_GAP, tileSize } from './FileTiles';


/** The unit's photos and videos: each with its ×, what is going up beside them, and the two ways to add (prototype `evid`). */
export function EvidenceGrid({ desk, place, dispatch, canWrite }: { desk: DispatchDesk; place: DispatchPlace; dispatch: PlantDispatch; canWrite: boolean }) {
  const colors = useColores();
  const [viewing, setViewing] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const files = dispatch.files ?? [];
  const uploads = desk.state.uploads.filter((one) => one.dispatchId === dispatch.id);
  const size = tileSize(width);
  const add = (testID: string, icon: ReactNode, label: string, onPress: () => void) => <Pressable testID={testID} onPress={onPress} style={{ width: size, height: size }} className="items-center justify-center gap-1.5 rounded-[22px] bg-surface">{icon}<Text className="text-[14px] font-bold text-primary">{label}</Text></Pressable>;
  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      <Text className={`px-2.5 pb-2 text-[13px] font-bold ${MUTED}`}>Evidencias · {dispatch.evidenceCount}</Text>
      {size ? (
        <View testID="evidencias" className="flex-row flex-wrap" style={{ gap: TILE_GAP }}>
          {files.map((file, index) => <FileTile key={file.id} file={file} at={index + 1} size={size} desk={desk} removable={canWrite && canRemoveFile(dispatch, files)} onOpen={() => setViewing(index)} />)}
          {uploads.map((upload) => <PendingTile key={upload.id} desk={desk} upload={upload} size={size} />)}
          {canWrite ? add('tomar-foto', <Camera size={26} color={colors.primary} />, 'Tomar foto', () => void shootEvidence(desk, place)) : null}
          {canWrite ? add('elegir-de-galeria', <ImagePlus size={26} color={colors.primary} />, 'Galería', () => void pickEvidence(desk, place)) : null}
        </View>
      ) : null}
      {viewing === null ? null : <EvidenceViewer desk={desk} canRemove={canRemoveFile(dispatch, files)} files={files} at={Math.min(viewing, files.length - 1)} canWrite={canWrite} onMove={setViewing} onClose={() => setViewing(null)} />}
    </View>
  );
}
