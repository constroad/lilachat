import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Check, Clapperboard, FileMusic, ListMusic, Mic, VolumeOff } from 'lucide-react-native';
import { STICKER_SOUND_PRESETS } from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { reportarError } from '../../ui/reportarError';
import { useColores } from '../../ui/tema';
import { VoiceClipRecorder } from './VoiceClipRecorder';
import { ListenChip, SoundOption } from './SoundOptionCard';
import { SpokenVoiceOption } from './SpokenVoiceOption';
import type { StickerVoiceDoor } from './stickerVoiceDoor';
import { itemEntering } from './panelEntering';
import { previewPreset, stopSoundPreview, toggleClipPreview, useClipPreviewPlaying } from './soundPreview';
import { pickedAudioRefusal, type AudioClip, type SoundChoice } from './videoStickerSound';

/** «Sonidos de Obrix»: our wink sounds, a row of the list with its chips; a tap chooses one and plays it. */
function PresetRow(props: { choice: SoundChoice | null; onChoose: (choice: SoundChoice) => void; order: number }) {
  const colors = useColores();
  const reducedMotion = useReducedMotion();
  const chosen = props.choice?.kind === 'preset';
  return (
    <Animated.View entering={itemEntering(props.order, reducedMotion)} className="gap-2 border-t border-outline/15 px-[18px] py-3">
      <View className="flex-row items-center gap-3.5">
        <ListMusic size={22} color={chosen ? colors.primary : colors['on-surface']} />
        <Text className={`flex-1 text-[15px] font-semibold ${chosen ? 'text-primary' : 'text-on-surface'}`}>Sonidos de Obrix</Text>
        {chosen ? <Check size={20} color={colors.primary} /> : null}
      </View>
      <View className="flex-row flex-wrap gap-2 pl-9">
        {STICKER_SOUND_PRESETS.map((preset) => {
          const selected = props.choice?.kind === 'preset' && props.choice.presetId === preset.id;
          return (
            <Pressable key={preset.id} testID={`sonido-preset-${preset.id}`} accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={() => { props.onChoose({ kind: 'preset', presetId: preset.id }); previewPreset(preset.id); }} className={`h-[34px] items-center justify-center rounded-full border px-[13px] ${selected ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
              <Text className={`text-[13px] font-bold ${selected ? 'text-background' : 'text-on-surface'}`}>{preset.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

/** «Elegir un audio del teléfono»: an audio of 4 MB at most, copied where the upload can read it. */
async function pickPhoneAudio(): Promise<{ clip: AudioClip } | { refusal: string } | null> {
  try {
    const picked = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, multiple: false });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return null;
    const refusal = pickedAudioRefusal(asset);
    if (refusal) return { refusal };
    return { clip: { uri: asset.uri, name: asset.name, mime: asset.mimeType!, bytes: asset.size ?? 0 } };
  } catch (error) {
    reportarError('pickPhoneAudio', error);
    return { refusal: 'No se pudo abrir ese audio.' };
  }
}

/**
 * «Sonido del sticker» (José 26/11, design ss-02): the video's own sound (by
 * default), a voice recorded here, an audio of the phone, one of «Sonidos de
 * Lilachat», or none. A choice applies at once; «Listo» closes. A GIF has no
 * sound of its own: `offerOriginal` false hides that option (José 26/11).
 */
export function StickerSoundSheet(props: { visible: boolean; offerOriginal?: boolean; /** null: nothing chosen yet (a saved sticker, José 27/11). */ choice: SoundChoice | null; clipLength: string; onChoose: (choice: SoundChoice) => void; onPreviewOriginal: () => void; onClose: () => void; /** «Listo» says what it does: «Guardar sonido» on a saved sticker. */ doneLabel?: string; /** Its own «Listo» (a saved sticker saves there); the backdrop and back only close. */ onDone?: () => void; /** What it sounds like now, under the title. */ current?: string; /** «Voz» for an admin of the open space (José 27/11); null hides it. */ voiceDoor?: StickerVoiceDoor | null }) {
  const { choice, onChoose } = props;
  const [notice, setNotice] = useState('');
  /** A voice or an audio already made stays when another choice is tried and then this one again. */
  const [kept, setKept] = useState<{ voice: AudioClip | null; upload: AudioClip | null }>({ voice: null, upload: null });
  const voiceClip = choice?.kind === 'voice' ? choice.clip : kept.voice;
  const uploadClip = choice?.kind === 'upload' ? choice.clip : kept.upload;
  const uploadPlaying = useClipPreviewPlaying(uploadClip?.uri ?? null);

  const choose = (next: SoundChoice) => {
    stopSoundPreview();
    setNotice('');
    onChoose(next);
  };
  const recorded = (clip: AudioClip) => {
    setKept((before) => ({ ...before, voice: clip }));
    onChoose({ kind: 'voice', clip });
  };
  const chooseUpload = async () => {
    choose({ kind: 'upload', clip: uploadClip });
    const picked = await pickPhoneAudio();
    if (!picked) return;
    if ('refusal' in picked) return setNotice(picked.refusal);
    setKept((before) => ({ ...before, upload: picked.clip }));
    onChoose({ kind: 'upload', clip: picked.clip });
  };
  const close = () => {
    stopSoundPreview();
    props.onClose();
  };

  return (
    <Sheet visible={props.visible} onClose={close} testID="hoja-sonido-sticker" dragArea="handle" maxHeight="88%" keyboard="avoid" tone="background" className="px-3">
      <ScrollView contentContainerStyle={{ gap: 10, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
        {/* One UI (José 15/12, prototype `soundSheet()`): an 18 title, one list of rows, and «Voz» in its own card. */}
        <View className="px-2 pb-1">
          <Text className="text-[18px] font-extrabold text-on-surface">Sonido del sticker</Text>
          <Text className="text-[13px] text-on-surface-variant">Se escucha cuando lo tocan. Hasta 6 segundos.</Text>
          {props.current ? <Text testID="sonido-actual-sticker" className="pt-1 text-[13px] font-semibold text-primary">{props.current}</Text> : null}
        </View>
        <View testID="lista-sonidos-sticker" className="overflow-hidden rounded-[22px] bg-surface">
          {props.offerOriginal === false ? null : (
            <SoundOption
              testID="sonido-original"
              Icon={Clapperboard}
              title="Sonido original del video"
              divider={false}
              order={0}
              selected={choice?.kind === 'original'}
              onPress={() => choose({ kind: 'original' })}
              detail={<ListenChip testID="escuchar-sonido-original" label={props.clipLength} onPress={() => { choose({ kind: 'original' }); props.onPreviewOriginal(); }} />}
            />
          )}
          <SoundOption testID="sonido-grabar" Icon={Mic} title="Grabar tu voz" divider={props.offerOriginal !== false} order={1} selected={choice?.kind === 'voice'} onPress={() => choose({ kind: 'voice', clip: voiceClip })} detail={<Text className="text-[12px] font-semibold text-on-surface-variant">Mantén presionado para grabar</Text>}>
            <VoiceClipRecorder clip={voiceClip} onRecorded={recorded} />
          </SoundOption>
          <SoundOption
            testID="sonido-subir"
            Icon={FileMusic}
            title="Elegir un audio del teléfono"
            order={2}
            selected={choice?.kind === 'upload'}
            onPress={() => void chooseUpload()}
            detail={uploadClip ? <ListenChip testID="escuchar-audio-sticker" label={uploadClip.name} playing={uploadPlaying} onPress={() => toggleClipPreview(uploadClip.uri)} /> : <Text className="text-[12px] font-semibold text-on-surface-variant">MP3, M4A u otro, hasta 4 MB</Text>}
          />
          <PresetRow choice={choice} onChoose={choose} order={3} />
          <SoundOption testID="sin-sonido" Icon={VolumeOff} title="Sin sonido" order={4} selected={choice?.kind === 'none'} onPress={() => choose({ kind: 'none' })} detail={<Text className="text-[12px] font-semibold text-on-surface-variant">El sticker se mueve sin sonar</Text>} />
        </View>
        {props.voiceDoor ? <SpokenVoiceOption choice={choice} door={props.voiceDoor} onChoose={(next) => { setNotice(''); onChoose(next); }} onNotice={setNotice} /> : null}
        {notice ? <Text testID="aviso-sonido-sticker" className="px-2 text-[13px] text-error">{notice}</Text> : null}
        <Pressable testID="listo-sonido-sticker" onPress={props.onDone ? () => { stopSoundPreview(); props.onDone?.(); } : close} className="mt-1 min-h-[48px] items-center justify-center rounded-full bg-primary active:opacity-80">
          <Text className="text-[15px] font-bold text-on-primary">{props.doneLabel ?? 'Listo'}</Text>
        </Pressable>
      </ScrollView>
    </Sheet>
  );
}
