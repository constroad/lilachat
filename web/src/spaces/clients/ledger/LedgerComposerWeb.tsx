import { useRef, type RefObject } from 'react';
import { Camera, Mic, Plus, SendHorizontal } from 'lucide-react';
import { DICTATION_TEXT } from '@lilachat/shared';
import { shootOrPick } from '../../../chat/camera/cameraRequests';
import { BarNotice, PendingChip, RecordingPill } from './LedgerBarPartsWeb';
import type { LedgerMessage } from './useLedgerMessage';
import type { VoiceNote } from './useVoiceNote';

const PICTURES = 'image/jpeg,image/png,image/webp,image/heic,application/pdf';
export const EXAMPLES = ['Adelanto del cliente', 'Gasto reembolsable: ', 'Compra de insumos: '];

/** What to try, in a row over the writing bar until the person says something (prototype `.sug`). */
export function Suggestions({ onPick }: { onPick: (example: string) => void }) {
  return (
    <div data-testid="obrix-cuenta-sugerencias" className="flex shrink-0 gap-2 overflow-x-auto px-3 pb-1.5 pt-1 [scrollbar-width:none]">
      {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => onPick(example)} className="min-h-[40px] shrink-0 whitespace-nowrap rounded-full bg-surface px-3.5 text-[14px] font-bold text-on-surface">{example.trim().replace(/:$/, '')}</button>)}
    </div>
  );
}

const ROUND = 'grid h-12 w-12 shrink-0 place-items-center rounded-full';
const SMALL = 'grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5';
const MIC_LABEL = 'Grabar un audio para Obrix';

type ComposerProps = {
  message: LedgerMessage;
  /** The voice note, where the assistant is on and agentes can hear; null elsewhere. */
  note: VoiceNote | null;
  inputRef: RefObject<HTMLInputElement>;
};

/** A hidden file input that hands over the picked file and lets the same one be picked again. */
function FileInput(props: { inputRef: RefObject<HTMLInputElement>; onFile: (file: File | undefined) => void }) {
  return <input ref={props.inputRef} type="file" accept={PICTURES} data-testid="obrix-cuenta-archivo" className="hidden" onChange={(event) => { props.onFile(event.target.files?.[0]); event.target.value = ''; }} />;
}

/** What the round button is: the microphone with nothing to send, send of the note while recording, send otherwise. */
type Round = 'mic' | 'note' | 'send';
function roundOf(message: LedgerMessage, note: VoiceNote | null): Round {
  if (note?.recording) return 'note';
  return note && !message.text.trim() && !message.pending ? 'mic' : 'send';
}

function RoundButton({ round, message, note }: { round: Round; message: LedgerMessage; note: VoiceNote | null }) {
  if (round === 'mic') return <button type="button" data-testid="obrix-cuenta-hablar" aria-label={MIC_LABEL} onClick={note?.start} className={`${ROUND} bg-badge text-on-badge`}><Mic size={22} /></button>;
  const empty = round === 'send' && !message.text.trim() && !message.pending;
  return (
    <button type={round === 'send' ? 'submit' : 'button'} data-testid="obrix-cuenta-enviar" aria-label="Enviar" disabled={empty || message.writing} onClick={round === 'note' ? () => void message.sendNote() : undefined} className={`${ROUND} bg-badge text-on-badge disabled:opacity-40`}>
      <SendHorizontal size={22} />
    </button>
  );
}

/** The text with the camera inside; with a voucher waiting and no words yet, the microphone too, to say them. */
function TextPill({ message, note, inputRef, onCamera }: ComposerProps & { onCamera: () => void }) {
  const micInside = Boolean(note && message.pending && !message.text.trim());
  return (
    <div className="flex h-12 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full bg-surface pl-4 pr-1.5">
      <input ref={inputRef} data-testid="obrix-cuenta-entrada" value={message.text} onChange={(event) => message.setText(event.target.value)} placeholder="Escribe o graba un audio…" aria-label="Escríbele a Obrix" autoComplete="off" className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant" />
      <button type="button" data-testid="obrix-cuenta-camara" aria-label="Tomar la foto del voucher" onClick={onCamera} className={SMALL}><Camera size={22} /></button>
      {micInside ? <button type="button" data-testid="obrix-cuenta-hablar" aria-label={MIC_LABEL} onClick={note?.start} className={SMALL}><Mic size={22} /></button> : null}
    </div>
  );
}

/**
 * The writing bar at the foot of the window (prototype `.bar` and `.pill`), as a chat (José 18/12): «+» and the camera
 * leave the voucher waiting over the bar; the words are typed or recorded; everything goes with «Enviar», as one message.
 */
export function Composer(props: ComposerProps) {
  const { message, note } = props;
  const picker = useRef<HTMLInputElement>(null);
  const camera = () => shootOrPick({ title: 'Voucher' }, {}, () => picker.current?.click(), message.pick);
  return (
    <div className="flex shrink-0 flex-col">
      <BarNotice writing={message.writing ? DICTATION_TEXT.writing : null} notice={message.notice} />
      {message.pending ? <PendingChip pending={message.pending} onDrop={message.drop} /> : null}
      <form onSubmit={(event) => void message.send(event)} className="flex items-center gap-2 px-2.5 pb-3.5 pt-1.5">
        <button type="button" data-testid="obrix-cuenta-adjuntar" aria-label="Adjuntar el voucher" onClick={() => picker.current?.click()} className={`${ROUND} bg-surface text-on-surface`}><Plus size={22} /></button>
        <FileInput inputRef={picker} onFile={message.pick} />
        {note?.recording ? <RecordingPill ms={note.ms} onDiscard={note.discard} /> : <TextPill {...props} onCamera={camera} />}
        <RoundButton round={roundOf(message, note)} message={message} note={note} />
      </form>
    </div>
  );
}
