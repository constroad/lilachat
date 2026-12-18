import { Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, Mic, Plus, SendHorizontal, Volume2, VolumeX, X } from 'lucide-react-native';
import { TALK_TEXT } from '@lilachat/shared';
import { OwnedTextInput } from '../../../chat/commands/steps/OwnedTextInput';
import { VoiceHalo } from '../../../chat/voice/VoiceLight';
import { useTellFocus } from '../../../ui/form/useFocusedField';
import { useColores } from '../../../ui/tema';
import type { useLedgerTalk } from './useLedgerTalk';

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

type BarProps = { text: string; onText: (text: string) => void; onSend: () => void; onGallery: () => void; onCamera: () => void; onTalk: () => void; canTalk: boolean };

/** The bar of the chat (prototype `.bar`): «+» for the gallery, the box with the camera inside, and the microphone, or send once there is text. */
export function LedgerBar(props: BarProps) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const hasText = Boolean(props.text.trim());
  return (
    <View className="flex-row items-center gap-2">
      <Pressable testID="obrix-cuenta-adjuntar" accessibilityRole="button" accessibilityLabel="Adjuntar el voucher de la galería" onPress={props.onGallery} className="h-12 w-12 items-center justify-center rounded-full bg-surface">
        <Plus size={22} color={colors['on-surface']} />
      </Pressable>
      <View className="h-12 min-w-0 flex-1 flex-row items-center rounded-full bg-surface pl-4 pr-1">
        <OwnedTextInput inset testID="obrix-cuenta-entrada" value={props.text} onChangeText={props.onText} onFocus={tellFocus} placeholder="Adelanto o gasto…" placeholderTextColor={colors['on-surface-variant']} accessibilityLabel="Escríbele a Obrix" returnKeyType="send" blurOnSubmit={false} onSubmitEditing={props.onSend} className="h-full min-w-0 flex-1 text-[16px] text-on-surface" />
        <Pressable testID="obrix-cuenta-camara" accessibilityRole="button" accessibilityLabel="Fotografiar el voucher" onPress={props.onCamera} className="h-[38px] w-[38px] items-center justify-center rounded-full">
          <Camera size={21} color={colors['on-surface-variant']} />
        </Pressable>
      </View>
      {hasText || !props.canTalk ? (
        <Pressable testID="obrix-cuenta-enviar" accessibilityRole="button" accessibilityLabel="Enviar" disabled={!hasText} onPress={props.onSend} className={`h-12 w-12 items-center justify-center rounded-full bg-badge ${hasText ? '' : 'opacity-40'}`}>
          <SendHorizontal size={21} color={colors['on-badge']} />
        </Pressable>
      ) : (
        <Pressable testID="obrix-cuenta-hablar" accessibilityRole="button" accessibilityLabel="Hablar con Obrix" onPress={props.onTalk} className="h-12 w-12 items-center justify-center rounded-full bg-badge">
          <Mic size={21} color={colors['on-badge']} />
        </Pressable>
      )}
    </View>
  );
}

/** The microphone is open: what I said, her voice, and the way out (prototype «Hablar con Lila»). */
export function TalkPanel({ talk }: { talk: ReturnType<typeof useLedgerTalk> }) {
  const colors = useColores();
  const { view, recording, denied } = talk;
  const said = [...view.lines].reverse().find((line) => line.who === 'me');
  const status = denied ? 'Permite el micrófono para hablar con Obrix.' : view.phase === 'listening' ? TALK_TEXT.listening : view.phase === 'speaking' ? 'Obrix te responde…' : TALK_TEXT.thinking;
  return (
    <View testID="obrix-cuenta-hablando" className="items-center gap-2 pb-1 pt-2">
      <Text accessibilityLiveRegion="polite" className="min-h-[24px] max-w-[320px] text-center text-[15px] italic text-on-surface-variant">{view.phase === 'listening' || !said ? status : said.text}</Text>
      <View className="w-full flex-row items-center justify-between">
        <Pressable testID="obrix-cuenta-voz" accessibilityRole="button" accessibilityLabel={view.voiceOff ? 'Encender la voz de Obrix' : 'Silenciar la voz de Obrix'} onPress={() => talk.mute(!view.voiceOff)} className={`h-11 w-11 items-center justify-center rounded-full bg-surface ${view.voiceOff ? 'opacity-50' : ''}`}>
          {view.voiceOff ? <VolumeX size={20} color={colors['on-surface']} /> : <Volume2 size={20} color={colors['on-surface']} />}
        </Pressable>
        <View className="h-16 w-16 items-center justify-center rounded-full bg-surface">
          {recording ? <VoiceHalo /> : null}
          <Mic size={26} color={colors['on-surface']} />
        </View>
        <Pressable testID="obrix-cuenta-terminar" accessibilityRole="button" accessibilityLabel="Terminar la conversación" onPress={talk.end} className="h-11 w-11 items-center justify-center rounded-full bg-on-surface">
          <X size={20} color={colors.surface} />
        </Pressable>
      </View>
      <Text className="text-[12px] text-on-surface-variant">{TALK_TEXT.onlyYou}</Text>
    </View>
  );
}
