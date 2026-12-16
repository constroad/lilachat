import { useState } from 'react';
import { AudioLines, Play } from 'lucide-react';
import { MAX_VOICE_TEXT, STICKER_VOICES, voiceTextOf, type StickerVoiceId } from '@lilachat/shared';
import type { StickerVoiceDoor } from './stickerVoiceDoor';
import type { SoundPick, SpokenPick } from './videoSticker';

type Props = { pick: SoundPick | null; door: StickerVoiceDoor; disabled: boolean; onPick: (pick: SoundPick) => void; onNotice: (message: string) => void };

/** Plays what «Escuchar» brought, and lets its address go when it ends. */
function playOnce(audio: Blob): void {
  const url = URL.createObjectURL(audio);
  const player = new Audio(url);
  player.onended = () => URL.revokeObjectURL(url);
  void player.play()?.catch(() => URL.revokeObjectURL(url));
}

/**
 * «Voz» (José 27/11, design sv-01): a phrase said by Valeria or Daniel, latino neutro, only for an admin of the space
 * (Voice Studio is one machine). «Escuchar» asks for it first; when it is not available it says so and can be retried.
 */
export function SpokenVoiceOption({ pick, door, disabled, onPick, onNotice }: Props) {
  const [listening, setListening] = useState(false);
  const spoken: SpokenPick | null = pick?.kind === 'spoken' ? pick : null;
  const choose = (change: Partial<Pick<SpokenPick, 'voiceId' | 'text'>>) =>
    onPick({ kind: 'spoken', voiceId: change.voiceId ?? spoken?.voiceId ?? 'valeria', text: change.text ?? spoken?.text ?? '', spaceId: door.spaceId });
  const listen = async () => {
    const text = spoken ? voiceTextOf(spoken.text) : null;
    if (!spoken || !text) return;
    setListening(true);
    const heard = await door.listen(spoken.voiceId, text);
    setListening(false);
    if (heard.ok) playOnce(heard.audio);
    else onNotice(heard.message);
  };
  // One UI (José 15/12, prototype `soundSheet()`): its own card under the list, «Voz» with «SOLO ADMINS».
  return (
    <div data-testid="tarjeta-voz-sticker" className={`overflow-hidden rounded-[22px] border-2 bg-background ${spoken ? 'border-primary' : 'border-transparent'}`}>
      <button type="button" role="radio" aria-checked={Boolean(spoken)} data-testid="sonido-voz" disabled={disabled} onClick={() => choose({})} className="block w-full px-4 pb-2.5 pt-3.5 text-left transition-colors hover:bg-outline/10 disabled:opacity-60">
        <span className="flex items-center gap-2">
          <AudioLines size={20} className={spoken ? 'text-primary' : 'text-on-surface'} />
          <b className="text-[15px] text-on-surface">Voz</b>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold uppercase text-primary">Solo admins</span>
        </span>
        <span className="mt-0.5 block text-[13px] text-on-surface-variant">Una frase dicha por Valeria o Daniel</span>
      </button>
      {spoken ? (
        <div className="flex flex-col gap-3 px-4 pb-4">
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">Escribe la frase <span data-testid="voz-contador" className="font-normal tracking-normal">{spoken.text.length}/{MAX_VOICE_TEXT}</span></span>
            <span className="flex items-start gap-2">
              <textarea data-testid="voz-frase" rows={2} maxLength={MAX_VOICE_TEXT} disabled={disabled} value={spoken.text} onChange={(event) => choose({ text: event.target.value })} placeholder="¡Buen trabajo, cuadrilla!" className="min-w-0 flex-1 resize-none rounded-[22px] bg-surface px-3.5 py-2.5 text-[14px] text-on-surface outline-none focus:ring-2 focus:ring-primary" />
              <button type="button" data-testid="voz-escuchar" disabled={disabled || listening || !voiceTextOf(spoken.text)} onClick={() => void listen()} className="mt-1 flex h-[34px] shrink-0 items-center gap-1.5 rounded-full bg-on-surface px-[13px] text-[13px] font-bold text-background disabled:opacity-50">
                <Play size={13} className="fill-current" /> {listening ? 'Preparando…' : 'Escuchar'}
              </button>
            </span>
          </label>
          <div role="radiogroup" aria-label="Voces" className="flex gap-2">
            {STICKER_VOICES.map((voice) => (
              <VoiceChip key={voice.id} id={voice.id} label={voice.label} detail={voice.detail} checked={spoken.voiceId === voice.id} disabled={disabled} onSelect={() => choose({ voiceId: voice.id })} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Valeria or Daniel, as One UI chips (prototype `.fc`): the chosen one filled with the ink; the detail as tooltip. */
function VoiceChip(props: { id: StickerVoiceId; label: string; detail: string; checked: boolean; disabled: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={props.checked} aria-label={`${props.label}, ${props.detail}`} title={props.detail} data-testid={`voz-${props.id}`} disabled={props.disabled} onClick={props.onSelect} className={`h-[34px] rounded-full border px-[13px] text-[13px] font-bold disabled:opacity-60 ${props.checked ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-surface'}`}>
      {props.label}
    </button>
  );
}
