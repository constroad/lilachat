import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, FileText, Mic, Plus, SendHorizontal, Trash2, X } from 'lucide-react-native';
import { OwnedTextInput } from '../../../chat/commands/steps/OwnedTextInput';
import { useTellFocus } from '../../../ui/form/useFocusedField';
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
      <Pressable testID="obrix-cuenta-quitar-adjunto" accessibilityRole="button" accessibilityLabel="Quitar la foto" onPress={onRemove} hitSlop={8} className="h-8 w-8 items-center justify-center rounded-full">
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
  return (
    <View className="flex-row items-center gap-2">
      <Pressable testID="obrix-cuenta-adjuntar" accessibilityRole="button" accessibilityLabel="Adjuntar el voucher de la galería" onPress={props.onGallery} className="h-12 w-12 items-center justify-center rounded-full bg-surface">
        <Plus size={22} color={colors['on-surface']} />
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
