import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Play, X } from 'lucide-react-native';
import { limaTime, waitsForSignal, type DispatchDesk, type LabFile, type PendingUpload } from '@lilachat/shared';
import { MUTED } from './dispatchPieces';

export const TILE_GAP = 8;
const TILE_WIDE = 150;
const LEAST_COLUMNS = 3;
const FILL = { width: '100%' as const, height: '100%' as const };

/** Three on a phone; on a tablet or turned, as many as fit at a size a finger and an eye can use. 0 until it is measured. */
export function tileSize(width: number): number {
  const columns = Math.max(LEAST_COLUMNS, Math.floor(width / TILE_WIDE));
  return width ? Math.floor((width - TILE_GAP * (columns - 1)) / columns) : 0;
}

/** On its way to Portal, or waiting on the phone for signal. */
export function PendingTile({ desk, upload, size, title }: { desk: DispatchDesk; upload: PendingUpload; size: number; /** The moment it is for. */ title?: string }) {
  if (waitsForSignal(upload)) return <KeptTile upload={upload} size={size} title={title} />;
  return (
    <View style={{ width: size }}>
      <View style={{ height: size }} className="overflow-hidden rounded-[22px] bg-surface">
        <Image source={{ uri: upload.preview }} style={[FILL, { opacity: 0.5 }]} contentFit="cover" />
        {upload.failed
          ? <Pressable testID="reintentar-subida" onPress={() => void desk.retryUpload(upload.id)} className="absolute inset-0 items-center justify-center bg-black/55"><Text className="text-[14px] font-bold text-white">Reintentar</Text></Pressable>
          : <View className="absolute inset-x-0 bottom-0 bg-black/60 py-1"><Text className="text-center text-[12px] font-bold text-white">{upload.ratio > 0 ? `${title ? '' : 'Subiendo '}${Math.round(upload.ratio * 100)} %` : 'Subiendo…'}</Text></View>}
        {upload.failed ? <Pressable accessibilityLabel="Descartar" onPress={() => desk.discardUpload(upload.id)} className="absolute right-0 top-0 h-11 w-11 items-center justify-center"><X size={18} color="white" /></Pressable> : null}
      </View>
      {title ? <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="mt-1.5 text-center text-[13px] font-bold text-on-surface">{title}</Text> : null}
      {upload.failed ? <Text className="mt-1 text-[12px] leading-4 text-error">{upload.failed}</Text> : null}
    </View>
  );
}

/** Kept on the phone without signal (E2E 17/12): it is no error, it goes by itself when the signal is back. */
function KeptTile({ upload, size, title }: { upload: PendingUpload; size: number; title?: string }) {
  return (
    <View testID="guardada-sin-senal" style={{ width: size }}>
      <View style={{ height: size }} className="overflow-hidden rounded-[22px] bg-surface">
        <Image source={{ uri: upload.preview }} style={[FILL, { opacity: 0.6 }]} contentFit="cover" />
        <View className="absolute inset-x-0 bottom-0 bg-black/60 py-1"><Text maxFontSizeMultiplier={1.1} className="text-center text-[12px] font-bold text-white">Sin señal</Text></View>
      </View>
      {title ? <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.1} className="mt-1.5 text-center text-[13px] font-bold text-on-surface">{title}</Text> : null}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className={`text-center text-[12px] ${MUTED}`}>Se sube sola</Text>
    </View>
  );
}

/** A photo or a video already in Portal, with its × when it can go. */
export function FileTile({ file, at, size, desk, removable, onOpen }: { file: LabFile; at: number; size: number; desk: DispatchDesk; removable: boolean; onOpen: () => void }) {
  return (
    <View style={{ width: size, height: size }} className="overflow-hidden rounded-[22px] bg-surface">
      <Pressable testID={`evidencia-${at}`} accessibilityLabel={`Ver ${file.name}`} onPress={() => onOpen()} style={FILL}>
        <Image source={{ uri: file.thumbUrl }} style={FILL} contentFit="cover" recyclingKey={file.id} />
        {file.kind === 'video' ? <View className="absolute inset-0 items-center justify-center"><View className="rounded-full bg-black/55 p-2"><Play size={20} color="white" /></View></View> : null}
        {file.takenAt ? <View className="absolute bottom-1.5 left-2 rounded-full bg-black/55 px-2"><Text className="text-[12px] font-semibold text-white">{limaTime(file.takenAt)}</Text></View> : null}
      </Pressable>
      {removable ? <Pressable testID={`quitar-${at}`} accessibilityLabel={`Quitar ${file.name}`} disabled={Boolean(desk.state.busy)} onPress={() => void desk.removeFile(file)} className="absolute right-0 top-0 h-12 w-12 items-center justify-center"><View className="h-7 w-7 items-center justify-center rounded-full bg-black/60"><X size={16} color="white" /></View></Pressable> : null}
    </View>
  );
}
