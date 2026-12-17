import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { DICTATION_TEXT, duracionDeVoz, type RecordingKind } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { GlassButton, SendButton, StatusPill } from '../writingBar/WritingBar';
import { LiveWave, VoiceHalo } from './VoiceLight';

const KINDS: readonly { value: RecordingKind; label: string }[] = [{ value: 'audio', label: 'Audio' }, { value: 'text', label: 'Texto' }];

/** «Audio | Texto» (José 17/12): chosen while it records without the finger, so a note asks nothing more. */
export function KindSwitch({ kind, onKind }: { kind: RecordingKind; onKind: (kind: RecordingKind) => void }) {
  return (
    <View className="items-center gap-1 pb-1">
      <View accessibilityRole="radiogroup" className="flex-row rounded-full bg-surface p-1 shadow-sm">
        {KINDS.map(({ value, label }) => (
          <Pressable key={value} testID={`grabar-como-${value}`} accessibilityRole="radio" accessibilityState={{ checked: kind === value }} onPress={() => onKind(value)} className={`min-h-[44px] justify-center rounded-full px-5 ${kind === value ? 'bg-on-surface' : ''}`}>
            <Text className={`text-[15px] ${kind === value ? 'text-surface' : 'text-on-surface-variant'}`}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {kind === 'text' ? (
        <View className="rounded-full bg-surface/85 px-3 py-0.5">
          <Text className="text-[13px] text-on-surface-variant">{DICTATION_TEXT.hint}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Discard({ testID, onPress }: { testID: string; onPress: () => void }) {
  const colors = useColores();
  return <GlassButton testID={testID} label="Cancelar la nota de voz" onPress={onPress} icon={<X size={22} color={colors.error} />} />;
}

export function RecordingClock({ ms }: { ms: number }) {
  return (
    <>
      <View className="h-2.5 w-2.5 rounded-full bg-error" />
      <Text testID="tiempo-voz" className="text-base font-semibold text-on-surface">{duracionDeVoz(ms)}</Text>
    </>
  );
}

/** Recording without the finger: out, and the time with the live wave. A field beside it would invite to write while talking. */
export function RecordingPill({ ms, onCancel }: { ms: number; onCancel: () => void }) {
  return (
    <>
      <Discard testID="btn-cancelar-voz" onPress={onCancel} />
      <StatusPill>
        <RecordingClock ms={ms} />
        <LiveWave />
      </StatusPill>
    </>
  );
}

/** Send, beating with the voice. */
export function SendVoice({ kind, onPress }: { kind: RecordingKind; onPress: () => void }) {
  return (
    <View>
      <VoiceHalo />
      <SendButton testID="btn-enviar-voz" label={kind === 'text' ? 'Escribir lo que dije' : 'Enviar la nota de voz'} onPress={onPress} />
    </View>
  );
}

/** A note on its way to words, or the one that could not be written: its audio is still here. */
export function DictationPill(props: { failed?: string; onDiscard: () => void; onSendAudio: () => void }) {
  return (
    <>
      <Discard testID="btn-descartar-dictado" onPress={props.onDiscard} />
      <StatusPill testID="barra-dictado">
        <Text className="min-w-0 flex-1 py-1 text-[14px] text-on-surface">{props.failed ?? DICTATION_TEXT.writing}</Text>
        {props.failed ? (
          <Pressable testID="btn-enviar-como-audio" accessibilityRole="button" onPress={props.onSendAudio} className="min-h-[44px] justify-center">
            <Text className="text-[14px] font-semibold text-primary">{DICTATION_TEXT.asAudio}</Text>
          </Pressable>
        ) : null}
      </StatusPill>
    </>
  );
}
