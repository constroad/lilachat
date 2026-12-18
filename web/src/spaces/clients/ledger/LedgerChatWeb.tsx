import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, Volume2, VolumeX, X } from 'lucide-react';
import { formKeyOf, TALK_TEXT, type CollectionRow, type LedgerRows } from '@lilachat/shared';
import { loadPerfil } from '../../../api';
import { AppForm } from '../../../chat/commands/AppForm';
import { useLilaChat, useTalks } from '../../../chat/voice/dictate';
import { VoiceHalo } from '../../../chat/voice/VoiceLight';
import { Overlay } from '../../../ui/Overlay';
import type { ServiceAskTarget } from '../useServiceAsk';
import { Composer, Suggestions } from './LedgerComposerWeb';
import { ChatHeader, Thread } from './LedgerThreadWeb';
import { useLedgerChat, useSeconds } from './useLedgerChat';
import { useLedgerTalk } from './useLedgerTalk';

/** The microphone is open: what I said, her voice, and the way out (prototype «Hablar con Lila»). */
function TalkPanel(props: { talk: ReturnType<typeof useLedgerTalk> }) {
  const { view, recording, failed } = props.talk;
  const said = [...view.lines].reverse().find((line) => line.who === 'me');
  const status = failed ?? (view.phase === 'listening' ? TALK_TEXT.listening : view.phase === 'speaking' ? 'Obrix te responde…' : TALK_TEXT.thinking);
  return (
    <div data-testid="obrix-cuenta-hablando" className="flex shrink-0 flex-col items-center gap-2 px-4 pb-3.5 pt-2">
      <p aria-live="polite" className="min-h-[24px] max-w-[320px] text-center text-[15px] italic text-on-surface-variant">{view.phase === 'listening' || !said ? status : said.text}</p>
      <div className="flex w-full items-center justify-between">
        <button type="button" data-testid="obrix-cuenta-voz" aria-label={view.voiceOff ? 'Encender la voz de Obrix' : 'Silenciar la voz de Obrix'} aria-pressed={!view.voiceOff} onClick={() => props.talk.mute(!view.voiceOff)} className={`grid h-11 w-11 place-items-center rounded-full bg-surface ${view.voiceOff ? 'opacity-50' : ''}`}>
          {view.voiceOff ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-surface text-on-surface">
          {recording ? <VoiceHalo /> : null}
          <Mic size={26} className="relative" />
        </span>
        <button type="button" data-testid="obrix-cuenta-terminar" aria-label="Terminar la conversación" onClick={props.talk.end} className="grid h-11 w-11 place-items-center rounded-full bg-on-surface text-surface"><X size={20} /></button>
      </div>
      <p className="text-[12px] text-on-surface-variant">{TALK_TEXT.onlyYou}</p>
    </div>
  );
}

type ChatProps = {
  target: ServiceAskTarget;
  chatId?: string;
  service: CollectionRow;
  /** What this person may run, as the page read it to offer the chat. */
  rows: LedgerRows | null;
  onSaved: () => void;
  onClose: () => void;
};

/**
 * Obrix over a service's «Cuenta», in a window of its own (José 18/12, prototype `svcchat`): a sheet on a phone, a dialog on
 * a computer. An advance of the client or an expense of the work, said or written and with the voucher's photo. Obrix
 * understands and asks, and writes only after a yes, with Portal's own form (which opens over this window). What it
 * answers is private: only the person sees it. The conversation lives while the window is open and goes with it.
 */
export function LedgerChatWeb(props: ChatProps) {
  const { jwt, spaceId } = props.target;
  const chat = useLedgerChat({ jwt, spaceId, serviceId: props.service.id, rows: props.rows, onSaved: props.onSaved });
  // The voice costs: only where the space turned its assistant on, and where agentes can hear and speak.
  const ownLila = useLilaChat(jwt, spaceId);
  const canHear = useTalks(jwt);
  const talkOn = Boolean(ownLila) && canHear && Boolean(props.chatId);
  const talk = useLedgerTalk({ jwt, spaceId, chatId: props.chatId ?? '', desk: chat.desk });
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const { view } = chat;
  const seconds = useSeconds(view.busy);
  // The window opens on the writing bar.
  useEffect(() => {
    input.current?.focus();
  }, []);

  const send = async (event?: FormEvent) => {
    event?.preventDefault();
    const said = text.trim();
    if (!said) return;
    setText('');
    await talk.announce(await chat.desk.hear(said));
  };
  const attach = async (picked: File | undefined) => {
    if (!picked) return;
    await talk.announce(await chat.desk.attach(picked, picked.type.startsWith('image/') ? URL.createObjectURL(picked) : undefined));
  };
  const open = chat.answers.openForm;
  const pick = (example: string) => {
    setText(example);
    input.current?.focus();
  };
  return (
    // Portal's form opens over this window: while it does, Escape and Back belong to it (it is drawn after, so it is above).
    <Overlay title="Obrix" look="chat" header={<ChatHeader serviceName={props.service.name} />} closeLabel="Cerrar el chat" closeTestId="obrix-cuenta-cerrar" onClose={open ? () => undefined : props.onClose}>
      <div data-testid="chat-obrix-cuenta" className="flex min-h-0 flex-1 flex-col">
        <Thread lines={view.lines} busy={view.busy} seconds={seconds} />
        <div className="shrink-0 px-3">
        </div>
        {talk.talking ? <TalkPanel talk={talk} /> : (
          <>
            {view.lines.some((line) => line.who === 'me') ? null : <Suggestions onPick={pick} />}
            <Composer text={text} onText={setText} onSend={send} onFile={(picked) => void attach(picked)} canTalk={talkOn} onTalk={talk.start} inputRef={input} />
          </>
        )}
      </div>
      {open ? (
        <AppForm key={formKeyOf(open)} answer={open} personName={loadPerfil()?.name} onReadPhoto={(fileId) => chat.answers.readPhoto(open.commandId, fileId)} onSubmit={(values) => chat.answers.submitForm(open, values)} onUpload={(picked, stamp) => chat.answers.uploadPhoto(open.commandId, picked, stamp)} onRefresh={(draft) => chat.answers.refreshForm(open, draft)} onPreview={(draft) => chat.answers.previewForm(open, draft)} onClose={() => chat.answers.dismiss(open.commandId)} />
      ) : null}
    </Overlay>
  );
}
