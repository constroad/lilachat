import { useRef, type FormEvent, type RefObject } from 'react';
import { Camera, Mic, Plus, SendHorizontal } from 'lucide-react';
import { shootOrPick } from '../../../chat/camera/cameraRequests';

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

type ComposerProps = {
  text: string;
  onText: (text: string) => void;
  onSend: (event?: FormEvent) => Promise<void>;
  /** A voucher's file, from the picker or the camera. */
  onFile: (file: File | undefined) => void;
  /** The open microphone is offered: where the assistant is on and agentes can hear and speak. */
  canTalk: boolean;
  onTalk: () => void;
  inputRef: RefObject<HTMLInputElement>;
};

/** A hidden file input that hands over the picked file and lets the same one be picked again. */
function FileInput(props: { testId: string; accept: string; inputRef: RefObject<HTMLInputElement>; onFile: (file: File | undefined) => void }) {
  return <input ref={props.inputRef} type="file" accept={props.accept} data-testid={props.testId} className="hidden" onChange={(event) => { props.onFile(event.target.files?.[0]); event.target.value = ''; }} />;
}

/**
 * The writing bar at the foot of the window (prototype `.bar` and `.pill`): «+» for the voucher's file, a pill with the
 * text and the camera inside, and the round button that is the microphone when the box is empty and the voice is on,
 * and send when there is text.
 */
export function Composer(props: ComposerProps) {
  const picker = useRef<HTMLInputElement>(null);
  const sends = Boolean(props.text.trim()) || !props.canTalk;
  return (
    <form onSubmit={(event) => void props.onSend(event)} className="flex shrink-0 items-center gap-2 px-2.5 pb-3.5 pt-1.5">
      <button type="button" data-testid="obrix-cuenta-adjuntar" aria-label="Adjuntar el voucher" onClick={() => picker.current?.click()} className={`${ROUND} bg-surface text-on-surface`}><Plus size={22} /></button>
      <FileInput testId="obrix-cuenta-archivo" accept={PICTURES} inputRef={picker} onFile={props.onFile} />
      <div className="flex h-12 min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full bg-surface pl-4 pr-1.5">
        <input ref={props.inputRef} data-testid="obrix-cuenta-entrada" value={props.text} onChange={(event) => props.onText(event.target.value)} placeholder="Adelanto o gasto…" aria-label="Escríbele a Obrix" autoComplete="off" className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-on-surface outline-none placeholder:text-on-surface-variant" />
        <button type="button" data-testid="obrix-cuenta-camara" aria-label="Tomar la foto del voucher" onClick={() => shootOrPick({ title: 'Voucher' }, {}, () => picker.current?.click(), props.onFile)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5"><Camera size={22} /></button>
      </div>
      {sends ? (
        <button type="submit" data-testid="obrix-cuenta-enviar" aria-label="Enviar" disabled={!props.text.trim()} className={`${ROUND} bg-badge text-on-badge disabled:opacity-40`}><SendHorizontal size={22} /></button>
      ) : (
        <button type="button" data-testid="obrix-cuenta-hablar" aria-label="Hablar con Obrix" onClick={props.onTalk} className={`${ROUND} bg-badge text-on-badge`}><Mic size={22} /></button>
      )}
    </form>
  );
}
