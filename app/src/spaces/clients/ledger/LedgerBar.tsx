import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, FileText, Image as ImageIcon, Mic, Plus, SendHorizontal, Trash2, X } from 'lucide-react-native';
import { OwnedTextInput } from '../../../chat/commands/steps/OwnedTextInput';
import { useTellFocus } from '../../../ui/form/useFocusedField';
import { SheetRow } from '../../../ui/SheetMenu';
import { useColores } from '../../../ui/tema';
import type { LedgerPhoto } from './useLedgerChat';

export const EXAMPLES = ['Adelanto del cliente', 'Gasto reembolsable: ', 'Compra de insumos: '];

/** The first things one may say, above the bar while nothing was said (prototype `.sug`). */
export function Suggestions({ onPick }: { onPick: (text: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="flex-grow-0" contentContainerStyle={{ gap: 8 }}>
      {EXAMPLES.map((example) => (
        <Pressable key={example} accessibilityRole="button" onPress={() => onPick(example)} className="min-h-[40px] justify-center rounded-full bg-surface px-3.5">
          <Text className="text-[14px] font-bold text-on-surface">{example.trim().replace(/:$/, '')}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** A note being recorded: how long it has been. */
const clock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

/** The photo that goes with the next message, over the bar until it is sent (José 18/12: «le adjunto la imagen y le grabo»). */
export function PendingPhoto({ photo, onRemove }: { photo: LedgerPhoto; onRemove: () => void }) {
  const colors = useColores();
  const picture = photo.mime.startsWith('image/');
  return (
    <View testID="obrix-cuenta-adjunto" className="flex-row items-center gap-2 self-start rounded-[14px] bg-surface p-1.5 pr-2">
      {picture ? <Image source={{ uri: photo.uri }} accessibilityLabel="Foto del voucher" className="rounded-[10px]" style={{ width: 48, height: 48 }} resizeMode="cover" /> : <FileText size={28} color={colors['on-surface-variant']} />}
      <Text className="text-[13px] font-semibold text-on-surface-variant">{picture ? 'Foto lista para enviar' : 'PDF listo para enviar'}</Text>
      <Pressable testID="obrix-cuenta-quitar-adjunto" accessibilityRole="button" accessibilityLabel={picture ? 'Quitar la foto' : 'Quitar el PDF'} onPress={onRemove} hitSlop={8} className="h-8 w-8 items-center justify-center rounded-full">
        <X size={18} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

type BarProps = {
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  onGallery: () => void;
  /** A PDF from the phone's files (José 22/12: «el voucher en foto o archivo pdf»). */
  onPdf: () => void;
  onCamera: () => void;
  /** Something waits to go: a photo. */
  hasPhoto: boolean;
  /** A note is being recorded, for this long. */
  recordingMs: number | null;
  onRecord: () => void;
  onDiscard: () => void;
  /** Notes are offered: agentes can turn them into words. */
  canRecord: boolean;
};

/** While a note is recorded, the box says so and offers to throw it away; the round button sends it. */
function RecordingBox(props: { ms: number; onDiscard: () => void }) {
  const colors = useColores();
  return (
    <View testID="obrix-cuenta-grabando" className="h-12 min-w-0 flex-1 flex-row items-center gap-2 rounded-full bg-surface pl-4 pr-1">
      <View className="h-2.5 w-2.5 rounded-full bg-error" />
      <Text className="flex-1 text-[15px] font-semibold text-on-surface">{`Grabando ${clock(props.ms)}`}</Text>
      <Pressable testID="obrix-cuenta-cancelar-audio" accessibilityRole="button" accessibilityLabel="Descartar el audio" onPress={props.onDiscard} className="h-[38px] w-[38px] items-center justify-center rounded-full">
        <Trash2 size={20} color={colors['on-surface-variant']} />
      </Pressable>
    </View>
  );
}

/** Where the voucher comes from: a picture of the gallery or a PDF of the phone's files (José 22/12). */
function AttachMenu({ onGallery, onPdf, onClose }: { onGallery: () => void; onPdf: () => void; onClose: () => void }) {
  const pick = (from: () => void) => () => {
    onClose();
    from();
  };
  return (
    <View testID="obrix-cuenta-adjuntar-menu" className="absolute bottom-14 left-0 z-10 w-[240px] overflow-hidden rounded-[16px] border border-outline/20 bg-surface shadow-lg">
      <SheetRow testID="obrix-cuenta-galeria" Icon={ImageIcon} label="Foto de la galería" onPress={pick(onGallery)} />
      <SheetRow testID="obrix-cuenta-pdf" Icon={FileText} label="Archivo PDF" onPress={pick(onPdf)} />
    </View>
  );
}

/**
 * The bar of the chat, as in any chat (José 18/12): «+» for the gallery, the box with the camera inside, and the round
 * button: the microphone records a note while there is nothing to send, and it is send when there is text, a photo or a
 * note being recorded. A photo waits over the bar; it goes with the words or the note of the same message.
 */
export function LedgerBar(props: BarProps) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const recording = props.recordingMs !== null;
  const sends = recording || Boolean(props.text.trim()) || props.hasPhoto || !props.canRecord;
  const ready = recording || Boolean(props.text.trim()) || props.hasPhoto;
  const [attaching, setAttaching] = useState(false);
  return (
    <View className="flex-row items-center gap-2">
      {attaching ? <AttachMenu onGallery={props.onGallery} onPdf={props.onPdf} onClose={() => setAttaching(false)} /> : null}
      <Pressable testID="obrix-cuenta-adjuntar" accessibilityRole="button" accessibilityLabel="Adjuntar el voucher: foto o PDF" accessibilityState={{ expanded: attaching }} onPress={() => setAttaching((open) => !open)} className="h-12 w-12 items-center justify-center rounded-full bg-surface">
        {attaching ? <X size={22} color={colors['on-surface']} /> : <Plus size={22} color={colors['on-surface']} />}
      </Pressable>
      {recording ? <RecordingBox ms={props.recordingMs ?? 0} onDiscard={props.onDiscard} /> : (
        <View className="h-12 min-w-0 flex-1 flex-row items-center rounded-full bg-surface pl-4 pr-1">
          <OwnedTextInput inset testID="obrix-cuenta-entrada" value={props.text} onChangeText={props.onText} onFocus={tellFocus} placeholder="Escribe o graba un audio…" placeholderTextColor={colors['on-surface-variant']} accessibilityLabel="Escríbele a Obrix" returnKeyType="send" blurOnSubmit={false} onSubmitEditing={props.onSend} className="h-full min-w-0 flex-1 text-[16px] text-on-surface" />
          <Pressable testID="obrix-cuenta-camara" accessibilityRole="button" accessibilityLabel="Fotografiar el voucher" onPress={props.onCamera} className="h-[38px] w-[38px] items-center justify-center rounded-full">
            <Camera size={21} color={colors['on-surface-variant']} />
          </Pressable>
        </View>
      )}
      {sends ? (
        <Pressable testID="obrix-cuenta-enviar" accessibilityRole="button" accessibilityLabel="Enviar" disabled={!ready} onPress={props.onSend} className={`h-12 w-12 items-center justify-center rounded-full bg-badge ${ready ? '' : 'opacity-40'}`}>
          <SendHorizontal size={21} color={colors['on-badge']} />
        </Pressable>
      ) : (
        <Pressable testID="obrix-cuenta-hablar" accessibilityRole="button" accessibilityLabel="Grabar un audio para Obrix" onPress={props.onRecord} className="h-12 w-12 items-center justify-center rounded-full bg-badge">
          <Mic size={21} color={colors['on-badge']} />
        </Pressable>
      )}
    </View>
  );
}
