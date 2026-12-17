import { Pressable, Text, View } from 'react-native';
import { Mic, Volume2, VolumeX, X } from 'lucide-react-native';
import { TALK_TEXT } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import type { ChatCommands } from '../commands/useChatCommands';
import { GlassButton } from '../writingBar/WritingBar';
import { useLilaTalk } from './useLilaTalk';
import { VoiceHalo } from './VoiceLight';

/** While talking with Lila the bar is the microphone, her voice and the way out (prototype «Hablar con Lila»). */
export function TalkBar(props: { commands: ChatCommands; appId: string; bottom: number; onEnd: (line: string) => void; onSaid?: (text: string) => void }) {
  const colors = useColores();
  const talk = useLilaTalk(props.commands, props.appId, props.onEnd, props.onSaid);
  const { phase, lines, proposal, voiceOff } = talk.view;
  const said = [...lines].reverse().find((line) => line.who === 'me');
  const status = talk.denied ? 'Permite el micrófono para hablar con Lila.' : phase === 'listening' ? TALK_TEXT.listening : TALK_TEXT.thinking;
  return (
    <View testID="barra-hablar-con-lila" className="items-center gap-3 px-2.5 pt-2" style={{ paddingBottom: props.bottom }}>
      <Text testID="lo-dicho" accessibilityLiveRegion="polite" className="min-h-[52px] max-w-[310px] text-center text-lg italic text-on-surface-variant">
        {phase === 'listening' || !said ? status : said.text}
      </Text>
      <View className="h-[76px] w-[76px] items-center justify-center rounded-full bg-surface shadow-sm">
        {phase === 'listening' ? <VoiceHalo /> : null}
        <Mic size={30} color={colors['on-surface']} />
      </View>
      <Text className="text-[13px] text-on-surface-variant">{TALK_TEXT.onlyYou}</Text>
      <View className="w-full flex-row items-center justify-between">
        <GlassButton testID="btn-voz-de-lila" label={voiceOff ? 'Encender la voz de Lila' : 'Silenciar la voz de Lila'} onPress={() => talk.mute(!voiceOff)} icon={voiceOff ? <VolumeX size={22} color={colors['on-surface-variant']} /> : <Volume2 size={22} color={colors['on-surface']} />} />
        {proposal ? (
          <Pressable testID="btn-enviar-propuesta" accessibilityRole="button" onPress={talk.post} className="min-h-[44px] justify-center rounded-full bg-badge px-5">
            <Text className="text-[15px] font-semibold text-on-badge">Enviar al canal</Text>
          </Pressable>
        ) : null}
        <Pressable testID="btn-terminar-conversacion" accessibilityRole="button" accessibilityLabel="Terminar la conversación" onPress={talk.close} className="h-[50px] w-[50px] items-center justify-center rounded-full bg-on-surface">
          <X size={22} color={colors.surface} />
        </Pressable>
      </View>
    </View>
  );
}
