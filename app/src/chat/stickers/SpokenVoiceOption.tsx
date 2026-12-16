import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { AudioLines, Play, Square } from 'lucide-react-native';
import { MAX_VOICE_TEXT, STICKER_VOICES, voiceTextOf, type StickerVoiceId } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { previewClip, stopSoundPreview, useClipPreviewPlaying } from './soundPreview';
import type { SpokenChoice } from './spokenVoice';
import type { StickerVoiceDoor } from './stickerVoiceDoor';
import type { SoundChoice } from './videoStickerSound';

type Props = { choice: SoundChoice | null; door: StickerVoiceDoor; onChoose: (choice: SoundChoice) => void; onNotice: (message: string) => void };

/**
 * «Voz» (José 27/11, design sv-01): a phrase said by Valeria or Daniel, latino neutro, only for an admin of the space
 * (Voice Studio is one machine). «Escuchar» asks for it first; when it is not available it says so and can be retried.
 */
export function SpokenVoiceOption({ choice, door, onChoose, onNotice }: Props) {
  const colors = useColores();
  const [listening, setListening] = useState(false);
  /** The last voice heard: its button says «Detener» while it sounds (José 27/11). */
  const [heardUri, setHeardUri] = useState<string | null>(null);
  const playing = useClipPreviewPlaying(heardUri);
  const spoken: SpokenChoice | null = choice?.kind === 'spoken' ? choice : null;
  const choose = (change: Partial<Pick<SpokenChoice, 'voiceId' | 'text'>>) =>
    onChoose({ kind: 'spoken', voiceId: change.voiceId ?? spoken?.voiceId ?? 'valeria', text: change.text ?? spoken?.text ?? '', spaceId: door.spaceId });
  const ready = spoken ? voiceTextOf(spoken.text) : null;
  const listen = async () => {
    if (playing) return stopSoundPreview();
    if (!spoken || !ready || listening) return;
    setListening(true);
    const heard = await door.listen(spoken.voiceId, ready);
    setListening(false);
    if (!heard.ok) return onNotice(heard.reason);
    setHeardUri(heard.uri);
    previewClip(heard.uri);
  };
  // One UI (José 15/12, prototype `soundSheet()`): its own card under the list, «Voz» with «SOLO ADMINS».
  return (
    <View testID="tarjeta-voz-sticker" className={`overflow-hidden rounded-[22px] bg-surface ${spoken ? 'border-2 border-primary' : 'border-2 border-transparent'}`}>
      <Pressable testID="sonido-voz" accessibilityRole="radio" accessibilityState={{ checked: Boolean(spoken) }} onPress={() => choose({})} className="px-4 pb-2.5 pt-3.5 active:bg-outline/10">
        <View className="flex-row items-center gap-2">
          <AudioLines size={20} color={spoken ? colors.primary : colors['on-surface']} />
          <Text className="text-[15px] font-bold text-on-surface">Voz</Text>
          <Text className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold uppercase text-primary">Solo admins</Text>
        </View>
        <Text className="mt-0.5 text-[13px] text-on-surface-variant">Una frase dicha por Valeria o Daniel</Text>
      </Pressable>
      {spoken ? (
        <View className="gap-3 px-4 pb-4">
          <View className="flex-row justify-between">
            <Text className="text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">Escribe la frase</Text>
            <Text testID="voz-contador" className="text-[12px] text-on-surface-variant">{spoken.text.length}/{MAX_VOICE_TEXT}</Text>
          </View>
          <View className="flex-row items-start gap-2">
            <TextInput testID="voz-frase" value={spoken.text} onChangeText={(text) => choose({ text })} maxLength={MAX_VOICE_TEXT} multiline placeholder="¡Buen trabajo, cuadrilla!" placeholderTextColor={colors['on-surface-variant']} className="min-h-[44px] flex-1 rounded-[22px] bg-background px-3.5 py-2.5 text-[15px] text-on-surface" style={{ textAlignVertical: 'top' }} />
            <Pressable testID="voz-escuchar" accessibilityRole="button" accessibilityState={{ selected: playing }} disabled={!playing && (!ready || listening)} onPress={() => void listen()} className={`h-[34px] flex-row items-center gap-1.5 rounded-full px-[13px] mt-[5px] ${playing || ready ? 'bg-on-surface' : 'border border-outline/25'} ${!playing && (!ready || listening) ? 'opacity-50' : ''}`}>
              {playing ? <Square size={14} color={colors.background} fill={colors.background} /> : <Play size={14} color={ready ? colors.background : colors['on-surface']} fill={ready ? colors.background : 'none'} />}
              <Text className={`text-[13px] font-bold ${playing || ready ? 'text-background' : 'text-on-surface'}`}>{playing ? 'Detener' : listening ? 'Preparando…' : 'Escuchar'}</Text>
            </Pressable>
          </View>
          <View accessibilityRole="radiogroup" className="flex-row gap-2">
            {STICKER_VOICES.map((voice) => (
              <VoiceChip key={voice.id} id={voice.id} label={voice.label} detail={voice.detail} selected={spoken.voiceId === voice.id} onPress={() => choose({ voiceId: voice.id })} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Valeria or Daniel, as One UI chips (prototype `.fc`): the chosen one filled with the ink. */
function VoiceChip(props: { id: StickerVoiceId; label: string; detail: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable testID={`voz-${props.id}`} accessibilityRole="radio" accessibilityLabel={`${props.label}, ${props.detail}`} accessibilityState={{ checked: props.selected }} onPress={props.onPress} className={`h-[34px] items-center justify-center rounded-full border px-[13px] ${props.selected ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
      <Text className={`text-[13px] font-bold ${props.selected ? 'text-background' : 'text-on-surface'}`}>{props.label}</Text>
    </Pressable>
  );
}
