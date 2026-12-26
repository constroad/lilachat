import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StatusBar, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Camera, Download, Pencil, Trash2, X } from 'lucide-react-native';
import { limaTime, type DispatchDesk, type LabFile } from '@lilachat/shared';
import { Modal } from '../../ui/Modal';
import { downloadToPhone } from '../../chat/fileActions';
import { useMargenes } from '../../ui/useMargenes';
import { MainButton } from './dispatchPieces';
import { DispatchSheet, QuestionSheet } from './UnitSheets';

const THUMB = { width: 48, height: 48, borderRadius: 12 };
const NAME_MAX = 80;

function Video({ url }: { url: string }) {
  const player = useVideoPlayer(url);
  return <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls />;
}

/** One photo or video at full size (prototype `ver`): download, rename, remove. */
/** A photo or video of Despachos as «Descargar» saves it (José 25/12): its own name, to the phone's Downloads. */
function evidenceDownloadOf(file: LabFile) {
  return { url: file.downloadUrl, nombre: file.name, mime: file.kind === 'video' ? 'video/mp4' : 'image/jpeg', cuando: file.takenAt ? new Date(file.takenAt) : new Date(), seq: 0 };
}

export function EvidenceViewer(props: { desk: DispatchDesk; canRemove: boolean; files: LabFile[]; at: number; canWrite: boolean; onMove: (at: number) => void; onClose: () => void; /** One more of the same moment. */ onAnother?: (at: number) => void }) {
  const { desk, files, at, canWrite } = props;
  const margins = useMargenes();
  const [asking, setAsking] = useState<'remove' | 'rename' | null>(null);
  const [name, setName] = useState('');
  const file = files[at];
  if (!file) return null;
  const action = (testID: string, icon: ReactNode, label: string, onPress: () => void, disabled = false) => <Pressable testID={testID} disabled={disabled} onPress={onPress} className={`min-h-[56px] flex-1 items-center justify-center gap-1 ${disabled ? 'opacity-40' : ''}`}>{icon}<Text className="text-[13px] font-semibold text-white">{label}</Text></Pressable>;
  const what = file.kind === 'video' ? 'este video' : 'esta foto';
  return (
    <>
      <Modal visible animationType="fade" fullWindow onRequestClose={props.onClose} statusBarTranslucent>
        <StatusBar barStyle="light-content" />
        <View testID="visor-evidencia" className="flex-1 bg-black" style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
          <View className="flex-row items-center px-2">
            <Pressable testID="visor-cerrar" accessibilityLabel="Cerrar" onPress={props.onClose} className="h-12 w-12 items-center justify-center"><X size={24} color="white" /></Pressable>
            <View className="min-w-0 flex-1 items-center"><Text numberOfLines={1} className="text-[16px] font-bold text-white">{file.name}</Text><Text className="text-[13px] text-white/70">{file.takenAt ? `${limaTime(file.takenAt)} · ` : ''}{at + 1} de {files.length}</Text></View>
            <View className="w-12" />
          </View>
          {file.kind === 'video' ? <Video key={file.id} url={file.url} /> : <Image source={{ uri: file.url }} style={{ flex: 1 }} contentFit="contain" transition={120} />}
          <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 12 }}>
            {files.map((one, index) => <Pressable key={one.id} accessibilityLabel={`Ver ${one.name}`} onPress={() => props.onMove(index)} className={`rounded-2xl border-2 ${index === at ? 'border-white' : 'border-transparent opacity-60'}`}><Image source={{ uri: one.thumbUrl }} style={THUMB} recyclingKey={one.id} /></Pressable>)}
          </ScrollView>
          <View className="flex-row">
            {action('visor-descargar', <Download size={20} color="white" />, 'Descargar', () => void downloadToPhone(evidenceDownloadOf(file), (reason) => desk.say({ message: reason, failed: true })))}
            {canWrite && props.onAnother ? action('visor-otra', <Camera size={20} color="white" />, 'Tomar otra', () => { props.onClose(); props.onAnother?.(at); }) : null}
            {canWrite ? action('visor-renombrar', <Pencil size={20} color="white" />, 'Renombrar', () => { setName(file.name); setAsking('rename'); }) : null}
            {canWrite ? action('visor-eliminar', <Trash2 size={20} color="white" />, 'Eliminar', () => setAsking('remove'), !props.canRemove) : null}
          </View>
        </View>
      </Modal>
      {asking === 'remove' ? <QuestionSheet title={`¿Eliminar ${what}?`} text="Se quita de aquí. Podrás deshacerlo enseguida." confirm="Eliminar" testID="confirmar-eliminar" onClose={() => setAsking(null)} onConfirm={() => { props.onClose(); void desk.removeFile(file); }} /> : null}
      {asking === 'rename' ? (
        <DispatchSheet title="Renombrar" testID="hoja-renombrar" typing onClose={() => setAsking(null)}>
          <TextInput testID="nuevo-nombre" autoFocus maxLength={NAME_MAX} value={name} onChangeText={setName} className="mb-3 min-h-[60px] rounded-[26px] bg-surface px-5 text-[17px] font-semibold text-on-surface" />
          <View className="flex-row"><MainButton testID="guardar-nombre" disabled={!name.trim()} label="Guardar" onPress={() => { setAsking(null); void desk.renameFile(file.id, name); }} /></View>
        </DispatchSheet>
      ) : null}
    </>
  );
}
