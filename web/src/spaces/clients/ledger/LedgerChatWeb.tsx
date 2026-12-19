import { useEffect, useRef } from 'react';
import { formKeyOf, type CollectionRow, type LedgerRows } from '@lilachat/shared';
import { loadPerfil } from '../../../api';
import { AppForm } from '../../../chat/commands/AppForm';
import { useLilaChat, useTalks } from '../../../chat/voice/dictate';
import { Overlay } from '../../../ui/Overlay';
import type { ServiceAskTarget } from '../useServiceAsk';
import { HeyObrixChip, VoiceToggle } from './LedgerBarPartsWeb';
import { Composer, Suggestions } from './LedgerComposerWeb';
import { ChatHeader, Thread } from './LedgerThreadWeb';
import { useLedgerChat, useSeconds } from './useLedgerChat';
import { useLedgerMessage } from './useLedgerMessage';
import { useLedgerVoice } from './useLedgerVoice';
import { useVoiceNote } from './useVoiceNote';
import { useHeyObrixChoice, useWakeWord } from './useWakeWord';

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
 * a computer. A normal chat: the voucher's photo and the words, typed or recorded, go together as one message, and Obrix
 * answers once, aloud where the voice is on. It writes only after a yes, with Portal's own form (which opens over this
 * window). What it answers is private: only the person sees it. The conversation lives while the window is open.
 */
export function LedgerChatWeb(props: ChatProps) {
  const { jwt, spaceId } = props.target;
  const chat = useLedgerChat({ jwt, spaceId, serviceId: props.service.id, rows: props.rows, onSaved: props.onSaved });
  // The voice costs: only where the space turned its assistant on, and where agentes can hear and speak.
  const ownLila = useLilaChat(jwt, spaceId);
  const canHear = useTalks(jwt);
  const voiceOn = Boolean(ownLila) && canHear && Boolean(props.chatId);
  const voice = useLedgerVoice({ jwt, spaceId, on: voiceOn });
  const recorder = useVoiceNote(jwt, props.chatId ?? '');
  const note = voiceOn ? recorder : null;
  const hey = useHeyObrixChoice();
  // «Hey Obrix» starts a note as the mic does; it listens only while it is on, voice is on and nothing speaks or records.
  const wake = useWakeWord({
    enabled: hey.on && voiceOn && !recorder.recording && !voice.speaking,
    onWake: () => {
      voice.stop();
      recorder.start();
    },
    onDenied: () => hey.choose(false),
  });
  const message = useLedgerMessage({ desk: chat.desk, note: recorder, speak: voice.speak });
  const input = useRef<HTMLInputElement>(null);
  const { view } = chat;
  const seconds = useSeconds(view.busy);
  // The window opens on the writing bar.
  useEffect(() => {
    input.current?.focus();
  }, []);

  const open = chat.answers.openForm;
  const pick = (example: string) => {
    message.setText(example);
    input.current?.focus();
  };
  const heyChip = voiceOn && wake.supported ? <HeyObrixChip on={hey.on} onToggle={() => hey.choose(!hey.on)} /> : null;
  const aside = voiceOn ? <>{heyChip}<VoiceToggle muted={voice.muted} onToggle={voice.toggleMute} /></> : null;
  const header = <ChatHeader serviceName={props.service.name} aside={aside} />;
  return (
    // Portal's form opens over this window: while it does, Escape and Back belong to it (it is drawn after, so it is above).
    <Overlay title="Obrix" look="chat" header={header} closeLabel="Cerrar el chat" closeTestId="obrix-cuenta-cerrar" onClose={open ? () => undefined : props.onClose}>
      <div data-testid="chat-obrix-cuenta" className="flex min-h-0 flex-1 flex-col">
        <Thread lines={view.lines} busy={view.busy} seconds={seconds} />
        {view.lines.some((line) => line.who === 'me') ? null : <Suggestions onPick={pick} />}
        <Composer message={message} note={note} inputRef={input} />
      </div>
      {open ? (
        <AppForm key={formKeyOf(open)} answer={open} personName={loadPerfil()?.name} onReadPhoto={(fileId) => chat.answers.readPhoto(open.commandId, fileId)} onSubmit={(values) => chat.answers.submitForm(open, values)} onUpload={(picked, stamp) => chat.answers.uploadPhoto(open.commandId, picked, stamp)} onRefresh={(draft) => chat.answers.refreshForm(open, draft)} onPreview={(draft) => chat.answers.previewForm(open, draft)} onClose={() => chat.answers.dismiss(open.commandId)} />
      ) : null}
    </Overlay>
  );
}
