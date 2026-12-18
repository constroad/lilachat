import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, Paperclip, SendHorizontal, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { formKeyOf, TALK_TEXT, type CollectionRow, type LedgerLineView } from '@lilachat/shared';
import { loadPerfil } from '../../../api';
import { AppForm } from '../../../chat/commands/AppForm';
import { EphemeralAnswers } from '../../../chat/commands/EphemeralAnswers';
import { useLilaChat, useTalks } from '../../../chat/voice/dictate';
import { VoiceHalo } from '../../../chat/voice/VoiceLight';
import { TAB_CARD } from '../ClientTabPartsWeb';
import type { ServiceAskTarget } from '../useServiceAsk';
import { hasAction, useLedgerChat } from './useLedgerChat';
import { useLedgerTalk } from './useLedgerTalk';

const PICTURES = 'image/jpeg,image/png,image/webp,image/heic,application/pdf';
const EXAMPLES = ['Adelanto del cliente', 'Gasto reembolsable: ', 'Compra de insumos: '];

function useSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return setSeconds(0);
    const since = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - since) / 1000)), 500);
    return () => clearInterval(timer);
  }, [active]);
  return seconds;
}

/** One line of the conversation: what I said (right, my bubble), what Obrix said (left), or a note. */
function Line({ line }: { line: LedgerLineView }) {
  if (line.who === 'note') return <p data-testid="obrix-cuenta-nota" className="px-2 text-center text-[13px] text-on-surface-variant">{line.text}</p>;
  const mine = line.who === 'me';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div data-testid={mine ? 'obrix-cuenta-mio' : 'obrix-cuenta-obrix'} className={`max-w-[85%] rounded-[20px] px-3 py-2 text-[15px] leading-snug ${mine ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-background text-on-surface'}`}>
        {line.thumb ? <img src={line.thumb} alt="Voucher" className="mb-1 max-h-[180px] rounded-[14px] object-cover" /> : null}
        {line.thumb && line.text === 'Voucher' ? null : line.text}
      </div>
    </div>
  );
}

/** The microphone is open: what I said, her voice, and the way out (prototype «Hablar con Lila»). */
function TalkPanel(props: { talk: ReturnType<typeof useLedgerTalk> }) {
  const { view, recording, failed } = props.talk;
  const said = [...view.lines].reverse().find((line) => line.who === 'me');
  const status = failed ?? (view.phase === 'listening' ? TALK_TEXT.listening : view.phase === 'speaking' ? 'Obrix te responde…' : TALK_TEXT.thinking);
  return (
    <div data-testid="obrix-cuenta-hablando" className="flex flex-col items-center gap-2 pb-1 pt-2">
      <p aria-live="polite" className="min-h-[24px] max-w-[320px] text-center text-[15px] italic text-on-surface-variant">{view.phase === 'listening' || !said ? status : said.text}</p>
      <div className="flex w-full items-center justify-between">
        <button type="button" data-testid="obrix-cuenta-voz" aria-label={view.voiceOff ? 'Encender la voz de Obrix' : 'Silenciar la voz de Obrix'} aria-pressed={!view.voiceOff} onClick={() => props.talk.mute(!view.voiceOff)} className={`grid h-11 w-11 place-items-center rounded-full bg-background ${view.voiceOff ? 'opacity-50' : ''}`}>
          {view.voiceOff ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-background text-on-surface">
          {recording ? <VoiceHalo /> : null}
          <Mic size={26} className="relative" />
        </span>
        <button type="button" data-testid="obrix-cuenta-terminar" aria-label="Terminar la conversación" onClick={props.talk.end} className="grid h-11 w-11 place-items-center rounded-full bg-on-surface text-surface"><X size={20} /></button>
      </div>
      <p className="text-[12px] text-on-surface-variant">{TALK_TEXT.onlyYou}</p>
    </div>
  );
}

/**
 * Obrix inside a service's «Cuenta» (José 18/12): an advance of the client or an expense of the work, said or written
 * and with the voucher's photo. Obrix understands and asks, and writes only after a yes, with Portal's own form. What
 * it answers is private: only the person sees it. Not drawn for who may run neither the payment nor the expense.
 */
export function LedgerChatWeb(props: { target: ServiceAskTarget; chatId?: string; service: CollectionRow; onSaved: () => void }) {
  const { jwt, spaceId } = props.target;
  const chat = useLedgerChat({ jwt, spaceId, serviceId: props.service.id, onSaved: props.onSaved });
  // The voice costs: only where the space turned its assistant on, and where agentes can hear and speak.
  const ownLila = useLilaChat(jwt, spaceId);
  const canHear = useTalks(jwt);
  const talkOn = Boolean(ownLila) && canHear && Boolean(props.chatId);
  const talk = useLedgerTalk({ jwt, spaceId, chatId: props.chatId ?? '', desk: chat.desk });
  const [text, setText] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const { view } = chat;
  const seconds = useSeconds(view.busy);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [view.lines.length]);
  if (!hasAction(chat.rows)) return null;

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
  return (
    <section data-testid="chat-obrix-cuenta" className={`${TAB_CARD} flex flex-col gap-2 p-3`}>
      <header className="flex items-center gap-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-on-surface text-background"><Sparkles size={20} /></span>
        <span className="min-w-0 flex-1"><b className="block text-[16px]">Obrix</b><span className="block text-[13px] text-on-surface-variant">Solo tú lo ves · adelantos y gastos de este servicio</span></span>
      </header>
      {view.lines.length === 0 ? <p className="px-1 text-[14px] text-on-surface-variant">Dime si es un adelanto del cliente o un gasto, y manda la foto del voucher. Lo leo y te pregunto antes de registrarlo.</p> : null}
      {view.lines.length ? (
        <div ref={scroll} data-testid="obrix-cuenta-lineas" className="flex max-h-[340px] flex-col gap-2 overflow-y-auto" aria-live="polite">
          {view.lines.map((line) => <Line key={line.key} line={line} />)}
          {view.busy ? <p data-testid="obrix-cuenta-trabajando" className="px-2 text-[13px] text-on-surface-variant">{`Obrix está trabajando… ${Math.max(1, seconds)} s`}</p> : null}
        </div>
      ) : null}
      <EphemeralAnswers answers={chat.cards} onDismiss={chat.answers.dismiss} onOpenForm={chat.answers.showForm} chatId="" jwt={jwt} />
      {talk.talking ? <TalkPanel talk={talk} /> : null}
      {view.lines.length === 0 ? (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => setText(example)} className="min-h-[40px] rounded-full bg-background px-3.5 text-[13px] font-bold">{example.trim().replace(/:$/, '')}</button>)}
        </div>
      ) : null}
      <form onSubmit={(event) => void send(event)} className="flex items-center gap-2">
        <button type="button" data-testid="obrix-cuenta-adjuntar" aria-label="Adjuntar el voucher" onClick={() => file.current?.click()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-background"><Paperclip size={20} /></button>
        <input ref={file} type="file" accept={PICTURES} data-testid="obrix-cuenta-archivo" className="hidden" onChange={(event) => { void attach(event.target.files?.[0]); event.target.value = ''; }} />
        <input data-testid="obrix-cuenta-entrada" value={text} onChange={(event) => setText(event.target.value)} placeholder="Adelanto o gasto…" aria-label="Escríbele a Obrix" className="h-11 min-w-0 flex-1 rounded-full bg-background px-4 text-[15px] outline-none placeholder:text-on-surface-variant" />
        {text.trim() || !talkOn || talk.talking ? (
          <button type="submit" data-testid="obrix-cuenta-enviar" aria-label="Enviar" disabled={!text.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-badge text-on-badge disabled:opacity-40"><SendHorizontal size={20} /></button>
        ) : (
          <button type="button" data-testid="obrix-cuenta-hablar" aria-label="Hablar con Obrix" onClick={talk.start} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-badge text-on-badge"><Mic size={20} /></button>
        )}
      </form>
      {open ? (
        <AppForm key={formKeyOf(open)} answer={open} personName={loadPerfil()?.name} onReadPhoto={(fileId) => chat.answers.readPhoto(open.commandId, fileId)} onSubmit={(values) => chat.answers.submitForm(open, values)} onUpload={(picked, stamp) => chat.answers.uploadPhoto(open.commandId, picked, stamp)} onRefresh={(draft) => chat.answers.refreshForm(open, draft)} onPreview={(draft) => chat.answers.previewForm(open, draft)} onClose={() => chat.answers.dismiss(open.commandId)} />
      ) : null}
    </section>
  );
}
