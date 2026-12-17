import { Mic, Volume2, VolumeX, X } from 'lucide-react';
import { TALK_TEXT } from '@lilachat/shared';
import type { ChatCommands } from '../commands/useChatCommands';
import { GlassButton } from '../writingBar/WritingBar';
import { useLilaTalk } from './useLilaTalk';
import { VoiceHalo } from './VoiceLight';

const ROUND = 'grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full shadow-md';

/** While talking with Lila the bar is the microphone, her voice and the way out (prototype «Hablar con Lila»). */
export function TalkBar(props: { commands: ChatCommands; appId: string; onEnd: (line: string) => void; onSaid?: (text: string) => void }) {
  const talk = useLilaTalk(props.commands, props.appId, props.onEnd, props.onSaid);
  const { phase, lines, proposal, voiceOff } = talk.view;
  const said = [...lines].reverse().find((line) => line.who === 'me');
  const status = talk.failed ?? (phase === 'listening' ? TALK_TEXT.listening : phase === 'speaking' ? null : TALK_TEXT.thinking);
  return (
    <div data-testid="barra-hablar-con-lila" className="flex flex-col items-center gap-3 pt-2">
      <p data-testid="lo-dicho" aria-live="polite" className="min-h-[52px] max-w-[310px] text-center text-lg italic leading-snug text-on-surface-variant">
        {phase === 'listening' || !said ? status : said.text}
      </p>
      <span className="relative grid h-[76px] w-[76px] place-items-center rounded-full bg-surface text-on-surface shadow-md">
        {phase === 'listening' ? <VoiceHalo /> : null}
        <Mic size={30} className="relative" />
      </span>
      <p className="text-[13px] text-on-surface-variant">{TALK_TEXT.onlyYou}</p>
      <div className="flex w-full items-center justify-between">
        <GlassButton data-testid="btn-voz-de-lila" aria-label={voiceOff ? 'Encender la voz de Lila' : 'Silenciar la voz de Lila'} aria-pressed={!voiceOff} onClick={() => talk.mute(!voiceOff)} className={voiceOff ? 'opacity-50' : ''}>
          {voiceOff ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </GlassButton>
        {proposal ? (
          <button type="button" data-testid="btn-enviar-propuesta" onClick={talk.post} className="min-h-[44px] rounded-full bg-badge px-5 text-[15px] font-semibold text-on-badge shadow-md">
            Enviar al canal
          </button>
        ) : null}
        <button type="button" data-testid="btn-terminar-conversacion" aria-label="Terminar la conversación" onClick={talk.close} className={`${ROUND} bg-on-surface text-surface`}>
          <X size={22} />
        </button>
      </div>
    </div>
  );
}
