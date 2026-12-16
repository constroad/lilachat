import { useRef, type CSSProperties } from 'react';
import { Check, Clapperboard, FileMusic, ListMusic, Mic, Play, VolumeOff } from 'lucide-react';
import { STICKER_SOUND_PRESETS, type StickerSoundPreset } from '@lilachat/shared';
import { playWinkSound, stopWinkSounds } from '../winkSounds';
import { VoiceRecorder } from './VoiceRecorder';
import { SoundOption } from './SoundOption';
import { SpokenVoiceOption } from './SpokenVoiceOption';
import type { StickerVoiceDoor } from './stickerVoiceDoor';
import { audioFileProblem, clipTime, type SoundPick } from './videoSticker';
import { riseOf } from './panelMotion';

/** A row of the list after the first: the line above it and its turn to rise. */
const rowOf = (order: number) => {
  const rise = riseOf(order);
  return { className: `${order ? 'border-t border-outline/15' : ''} ${rise.className}`, style: rise.style };
};

const AUDIO_ACCEPT = '.mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav';

type Props = {
  /** null: nothing chosen yet (a saved sticker keeps its sound until another is picked, José 27/11). */
  pick: SoundPick | null;
  /** A GIF has no sound of its own: «Sonido original» is not offered (design sc-01a). */
  hasOwnSound: boolean;
  clipMs: number;
  voice: Blob | null;
  upload: File | null;
  disabled: boolean;
  onPick: (pick: SoundPick) => void;
  onVoice: (voice: Blob) => void;
  onUpload: (file: File) => void;
  onNotice: (message: string) => void;
  /** «Voz» (José 27/11): only for an owner or admin of the open space; null hides it. */
  voiceDoor?: StickerVoiceDoor | null;
};

/**
 * «Sonido del sticker» (José 26/11, designs ss-02 and ss-04): the video's own
 * sound (default), a recorded voice, an uploaded audio, one of Lilachat's
 * sounds or none. Each option is a radio card; only the chosen one opens.
 */
export function StickerSoundPicker(props: Props) {
  const audioInput = useRef<HTMLInputElement>(null);
  const { pick, disabled } = props;
  const pickUpload = () => {
    props.onPick({ kind: 'upload' });
    if (!props.upload) audioInput.current?.click();
  };
  const takeAudio = (file: File | undefined) => {
    if (!file) return;
    const problem = audioFileProblem(file);
    if (problem) return props.onNotice(problem);
    props.onUpload(file);
    props.onPick({ kind: 'upload' });
  };
  return (
    // One UI (José 15/12, prototype `soundSheet()`): an 18 title, one list of rows, and «Voz» in its own card.
    <section role="radiogroup" aria-label="Sonido del sticker" className="flex flex-col gap-2.5">
      <h3 className="flex items-baseline justify-between gap-2 px-1 text-[18px] font-extrabold text-on-surface">
        Sonido del sticker <span className="text-[12px] font-semibold text-on-surface-variant">Hasta 6 segundos</span>
      </h3>
      <div data-testid="lista-sonidos-sticker" className="overflow-hidden rounded-[22px] bg-background">
        {props.hasOwnSound ? (
          <SoundOption testId="sonido-original" icon={<Clapperboard size={22} />} title="Sonido original del video" hint={`El audio del video, en el tramo elegido (${clipTime(props.clipMs)})`} checked={pick?.kind === 'original'} disabled={disabled} onSelect={() => props.onPick({ kind: 'original' })} {...rowOf(0)} />
        ) : null}
        <SoundOption testId="sonido-grabar" icon={<Mic size={22} />} title="Grabar tu voz" hint="Mantén presionado para grabar, o toca para empezar y parar" checked={pick?.kind === 'voice'} disabled={disabled} onSelect={() => props.onPick({ kind: 'voice' })} {...rowOf(props.hasOwnSound ? 1 : 0)}>
          {pick?.kind === 'voice' ? <VoiceRecorder voice={props.voice} disabled={disabled} onVoice={props.onVoice} onNotice={props.onNotice} /> : null}
        </SoundOption>
        <SoundOption testId="sonido-subir" icon={<FileMusic size={22} />} title="Elegir un audio" hint={props.upload ? props.upload.name : 'MP3, M4A o WAV'} checked={pick?.kind === 'upload'} disabled={disabled} onSelect={pickUpload} {...rowOf(2)}>
          {pick?.kind === 'upload' && props.upload ? (
            <button type="button" disabled={disabled} onClick={() => audioInput.current?.click()} className="text-[12px] font-bold text-primary disabled:opacity-50">Elegir otro audio</button>
          ) : null}
        </SoundOption>
        <input ref={audioInput} type="file" accept={AUDIO_ACCEPT} hidden data-testid="input-audio-sticker" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; takeAudio(file); }} />
        <PresetSounds pick={pick} disabled={disabled} onPick={props.onPick} {...rowOf(3)} />
        <SoundOption testId="sin-sonido" icon={<VolumeOff size={22} />} title="Sin sonido" hint="El sticker se mueve sin sonar" checked={pick?.kind === 'none'} disabled={disabled} onSelect={() => props.onPick({ kind: 'none' })} {...rowOf(4)} />
      </div>
      {props.voiceDoor ? <SpokenVoiceOption pick={pick} door={props.voiceDoor} disabled={disabled} onPick={props.onPick} onNotice={props.onNotice} /> : null}
    </section>
  );
}

/** «Sonidos de Obrix»: a row of the list with its chips; a click picks one and lets it be heard once. */
function PresetSounds({ pick, disabled, onPick, className, style }: { pick: SoundPick | null; disabled: boolean; onPick: (pick: SoundPick) => void; className: string; style?: CSSProperties }) {
  const choose = (preset: StickerSoundPreset) => {
    onPick({ kind: 'preset', presetId: preset.id });
    stopWinkSounds();
    playWinkSound(preset.sound);
  };
  const chosen = pick?.kind === 'preset' ? pick.presetId : null;
  return (
    <div className={`px-[18px] py-3 ${className}`} style={style}>
      <p className={`flex items-center gap-3.5 text-[15px] font-semibold ${chosen ? 'text-primary' : 'text-on-surface'}`}>
        <ListMusic size={22} className="shrink-0" />
        <span className="flex-1">Sonidos de Obrix</span>
        {chosen ? <Check aria-hidden size={20} className="shrink-0 text-primary" /> : null}
      </p>
      <div className="mt-2 flex flex-wrap gap-2 pl-9">
        {STICKER_SOUND_PRESETS.map((preset) => (
          <button key={preset.id} type="button" role="radio" aria-checked={chosen === preset.id} data-testid={`sonido-preset-${preset.id}`} disabled={disabled} onClick={() => choose(preset)} className={`flex h-[34px] items-center gap-1.5 rounded-full border px-[13px] text-[13px] font-bold disabled:opacity-60 ${chosen === preset.id ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-surface'}`}>
            <Play size={12} className="fill-current" /> {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}
