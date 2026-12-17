import type { ReactNode } from 'react';
import { Send, X } from 'lucide-react';
import { DICTATION_TEXT, duracionDeVoz, recordingChoices, type RecordingKind } from '@lilachat/shared';
import { LiveWave, VoiceHalo } from './voice/VoiceLight';
import { GlassButton, SendButton, WritingBar } from './writingBar/WritingBar';

const PILL = 'flex min-h-[50px] min-w-0 flex-1 items-center gap-2.5 rounded-[25px] bg-surface/85 px-4 text-sm text-on-surface shadow-md backdrop-blur-xl';

/** «Audio | Texto» (José 17/12): chosen while it records, so a note asks nothing more. */
function KindSwitch({ kinds, kind, onKind }: { kinds: readonly RecordingKind[]; kind: RecordingKind; onKind: (kind: RecordingKind) => void }) {
  const choices = recordingChoices(kinds);
  if (!choices.length) return null;
  return (
    <div className="mb-2 flex flex-col items-center gap-1">
      <div role="radiogroup" aria-label="Cómo enviar lo que dices" className="flex rounded-full bg-surface p-1 shadow-md">
        {choices.map(({ value, label }) => (
          <button key={value} type="button" role="radio" aria-checked={kind === value} data-testid={`grabar-como-${value}`} onClick={() => onKind(value)} className={`min-h-[44px] rounded-full px-5 text-[15px] transition-colors ${kind === value ? 'bg-on-surface text-surface' : 'text-on-surface-variant'}`}>
            {label}
          </button>
        ))}
      </div>
      {kind === 'text' ? <p className="rounded-full bg-surface/85 px-3 py-0.5 text-[13px] text-on-surface-variant">{DICTATION_TEXT.hint}</p> : null}
    </div>
  );
}

/** While recording: out, the time with the live wave, and send, which beats with the voice.*/
export function BarraDeGrabacion(props: { ms: number; kinds: readonly RecordingKind[]; kind: RecordingKind; onKind: (kind: RecordingKind) => void; onCancelar: () => void; onEnviar: () => void }) {
  return (
    <div data-testid="barra-grabacion">
      <KindSwitch kinds={props.kinds} kind={props.kind} onKind={props.onKind} />
      <WritingBar>
        <GlassButton data-testid="btn-cancelar-grabacion" aria-label="Descartar la nota de voz" onClick={props.onCancelar} className="text-error"><X size={22} /></GlassButton>
        <span className={PILL}>
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-error" />
          <span className="font-semibold tabular-nums">{duracionDeVoz(props.ms)}</span>
          <LiveWave />
        </span>
        <span className="relative shrink-0">
          <VoiceHalo />
          <SendButton data-testid="btn-enviar-grabacion" aria-label={props.kind === 'text' ? 'Escribir lo que dije' : 'Enviar la nota de voz'} onClick={props.onEnviar} className="relative"><Send size={20} /></SendButton>
        </span>
      </WritingBar>
    </div>
  );
}

/** A note on its way to words, or the one that could not be written: its audio is still here. */
export function DictationBar(props: { failed?: string; onDiscard: () => void; onSendAudio: () => void }) {
  const line: ReactNode = props.failed ?? DICTATION_TEXT.writing;
  return (
    <div data-testid="barra-dictado">
      <WritingBar>
        <GlassButton data-testid="btn-descartar-dictado" aria-label="Descartar la nota de voz" onClick={props.onDiscard} className="text-error"><X size={22} /></GlassButton>
        <span className={`${PILL} flex-wrap justify-between py-1`}>
          <span role="status" className={props.failed ? '' : 'motion-safe:animate-pulse'}>{line}</span>
          {props.failed ? <button type="button" data-testid="btn-enviar-como-audio" onClick={props.onSendAudio} className="min-h-[44px] font-semibold text-primary">{DICTATION_TEXT.asAudio}</button> : null}
        </span>
      </WritingBar>
    </div>
  );
}
