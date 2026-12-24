import { useEffect, useRef, useState } from 'react';
import { Check, Clock, Loader2, Send, TriangleAlert } from 'lucide-react';
import { WHATSAPP_ADMIN_ONLY, WHATSAPP_TEXT_MAX, whatsappCounts, whatsappCountsLine, whatsappHeaderLine, whatsappPeopleLine, whatsappRetrySeqs, whatsappTimeline } from '@lilachat/shared';
import { GroupMessageWeb } from './WhatsappGroupWeb';
import type { MensajeEnPantalla } from '../../../chat/types';
import { TAB_BODY, TAB_SCROLL } from '../ClientTabPartsWeb';
import { whatsappTimeOf, writeToWhatsapp, type ClientWhatsappView, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';
import { choiceOf } from './useWhatsappAsk';
import { GroupChooser, WA_FILLED, WhatsappThumb } from './WhatsappPartsWeb';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * The «WhatsApp» tab of a client's channel, only for a space's admin (José 23/12, approved prototype): the group,
 * what «Ahora no» left (its «Enviar» goes back to the chat with the banner), what went, and a box to write to the
 * group as the company.
 */
export { WhatsappOfferBanner, WhatsappPendingPill } from './WhatsappBannerWeb';

type Lookup = ReadonlyMap<number, MensajeEnPantalla>;


const filesLine = (entry: WhatsappLogEntry): string => whatsappCountsLine(whatsappCounts(entry.files.map((one) => one.kind)));

function GroupHead({ name, reads, people }: { name: string; reads: boolean; people: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[20px] bg-surface px-3 py-2.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-en-linea/15 text-en-linea"><WhatsappIcon size={20} /></span>
      <div className="min-w-0">
        <b className="block truncate text-[14.5px] leading-tight text-on-surface">{name}</b>
        <small className="block text-[12.5px] text-on-surface-variant">{whatsappHeaderLine(reads)}</small>
        {people ? <small data-testid="whatsapp-personas" className="block truncate text-[12.5px] text-on-surface-variant">{people}</small> : null}
      </div>
    </div>
  );
}

function PendingCard({ seqs, bySeq, onSend }: { seqs: readonly number[]; bySeq: Lookup; onSend: () => void }) {
  return (
    <div data-testid="whatsapp-pendientes" className="oneui-chat-rise flex flex-col gap-2.5 rounded-[20px] border border-dashed border-en-linea/45 bg-surface px-3 py-3">
      <div className="flex items-center gap-2">
        <Clock size={20} aria-hidden className="shrink-0 text-on-surface-variant" />
        <b className="min-w-0 flex-1 text-[14px] text-on-surface">{`${seqs.length} del chat sin enviar`}</b>
        <button type="button" data-testid="whatsapp-pendientes-enviar" onClick={onSend} className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] ${WA_FILLED}`}>
          <Send size={16} aria-hidden /> Enviar
        </button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {seqs.map((seq) => <WhatsappThumb key={seq} message={bySeq.get(seq)} className="h-[50px] w-[50px] rounded-xl" />)}
      </div>
      <small className="text-[12.5px] text-on-surface-variant">Se quedan aquí 7 días. También: mantén presionada la foto en el chat o usa el menú de la foto en el chat.</small>
    </div>
  );
}

function StatusMark({ status }: { status: WhatsappLogEntry['status'] }) {
  if (status === 'sending') return <Clock size={15} aria-label="Enviando…" className="shrink-0 animate-spin text-on-surface-variant motion-reduce:animate-none" />;
  if (status === 'failed') return <TriangleAlert size={15} aria-label="No se pudo enviar" className="shrink-0 text-error" />;
  return <Check size={15} aria-label="Enviado" className="shrink-0 text-en-linea" />;
}

function LogEntry({ entry, bySeq, onRetry }: { entry: WhatsappLogEntry; bySeq: Lookup; onRetry?: () => void }) {
  return (
    <li data-testid={`whatsapp-entrada-${entry.id}`} className="wa-entry-in ml-auto flex max-w-[84%] flex-col gap-1.5 rounded-[20px] rounded-br-md bg-en-linea/15 px-3 pb-1.5 pt-2">
      {entry.kind === 'files' ? (
        <div role="group" aria-label={filesLine(entry)} className="grid grid-cols-[repeat(4,46px)] gap-[3px]">
          {entry.files.map((file) => <WhatsappThumb key={file.seq} message={bySeq.get(file.seq)} kind={file.kind} className="h-[46px] w-[46px] rounded-lg" />)}
        </div>
      ) : null}
      {entry.text ? <p className="whitespace-pre-wrap break-words text-[15px] text-on-surface">{entry.text}</p> : null}
      <p className="flex items-center justify-end gap-1.5 text-[11.5px] text-on-surface-variant">
        {`${entry.by} · ${whatsappTimeOf(entry.at)}`}
        <StatusMark status={entry.status} />
      </p>
      {entry.message ? <p className="text-[12px] text-error">{entry.message}</p> : null}
      {onRetry ? (
        <button type="button" data-testid={`whatsapp-reintentar-${entry.id}`} onClick={onRetry} className={`flex h-9 items-center gap-1.5 self-end rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] ${WA_FILLED}`}>
          <Send size={16} aria-hidden /> Enviar de nuevo
        </button>
      ) : null}
    </li>
  );
}

function WriteBox(props: { view: ClientWhatsappView; target: WhatsappTarget; onSent: () => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choice = choiceOf(props.view, key);
  if (!choice) return null;
  const send = async () => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setError(null);
    const failed = await writeToWhatsapp(props.target, { text: clean, groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}) });
    setBusy(false);
    if (failed) return setError(failed);
    setText('');
    props.onSent();
  };
  return (
    <div className="shrink-0 border-t border-outline/15 bg-background px-3 pb-3 pt-2">
      <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap px-1.5 text-[12.5px] text-on-surface-variant">
          <span>Escribes como la empresa en</span>
          <GroupChooser choices={props.view.choices} choice={choice} onChange={setKey} testId="whatsapp-grupo" compact />
        </div>
        <div className="flex items-end gap-1.5">
          <textarea
            data-testid="whatsapp-texto"
            aria-label="Mensaje para el grupo"
            value={text}
            maxLength={WHATSAPP_TEXT_MAX}
            rows={1}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            placeholder="Mensaje para el grupo"
            className="max-h-[110px] min-h-[48px] flex-1 resize-none rounded-[24px] bg-surface px-4 py-3 text-[15.5px] text-on-surface outline-none placeholder:text-on-surface-variant focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button type="button" data-testid="whatsapp-enviar" aria-label="Enviar al grupo" disabled={!text.trim() || busy} onClick={() => void send()} className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition-transform active:scale-[0.94] disabled:opacity-40 ${WA_FILLED}`}>
            {busy ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <Send size={20} aria-hidden />}
          </button>
        </div>
        {error ? <p data-testid="whatsapp-error" className="px-1.5 text-[13px] text-error">{error}</p> : null}
      </div>
    </div>
  );
}

type TabProps = { view: ClientWhatsappView | null; target: WhatsappTarget | null; bySeq: Lookup; onChanged: () => void; /** The pending card's «Enviar»: the chat tab, with the banner on those. */ onSendPending: (seqs: number[]) => void };

function TabBody({ view, bySeq, onSendPending }: Omit<TabProps, 'target' | 'onChanged'> & { view: ClientWhatsappView }) {
  const head = choiceOf(view, null);
  const pending = view.pending;
  // What Obrix sent and what the group wrote, in one timeline (José 24/12).
  const timeline = whatsappTimeline(view.log, view.group);
  const manyGroups = new Set(view.choices.map((one) => one.group.id)).size > 1;
  // A failed send offers «Enviar de nuevo» with what did not reach the group (José 24/12), as the pending card does.
  const retryOf = (entry: WhatsappLogEntry) => {
    const seqs = whatsappRetrySeqs(entry, view.marks);
    return seqs.length ? () => onSendPending(seqs) : undefined;
  };
  return (
    <>
      {head ? <GroupHead name={head.group.name} reads={Boolean(view.group)} people={whatsappPeopleLine(view.group?.people ?? [])} /> : null}
      {pending?.seqs.length ? <PendingCard seqs={pending.seqs} bySeq={bySeq} onSend={() => onSendPending(pending.seqs)} /> : null}
      {!timeline.length && !pending?.seqs.length ? (
        <p data-testid="whatsapp-vacio" className="pt-8 text-center text-[14px] text-on-surface-variant">
          Aquí queda lo que se envía al grupo de WhatsApp del cliente.
        </p>
      ) : null}
      {timeline.length ? (
        <ul className="flex flex-col gap-2 pt-1">
          {timeline.map((item) => (item.side === 'mine' ? <LogEntry key={item.entry.id} entry={item.entry} bySeq={bySeq} onRetry={retryOf(item.entry)} /> : <GroupMessageWeb key={item.message.id} message={item.message} showGroup={manyGroups} />))}
        </ul>
      ) : null}
    </>
  );
}

export function ClientWhatsappTab(props: TabProps) {
  const { view, target } = props;
  const end = useRef<HTMLDivElement | null>(null);
  const count = (view?.log.length ?? 0) + (view?.group?.messages.length ?? 0);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [count]);
  return (
    <div data-testid="pestana-whatsapp" className="flex min-h-0 flex-1 flex-col">
      <div className={TAB_SCROLL}>
        <div className={TAB_BODY}>
          {view === null ? <p className="pt-10 text-center text-sm text-on-surface-variant">Cargando…</p> : <TabBody view={view} bySeq={props.bySeq} onSendPending={props.onSendPending} />}
          <div ref={end} />
        </div>
      </div>
      {view && target && view.can_write ? <WriteBox view={view} target={target} onSent={props.onChanged} /> : null}
      {view && !view.can_write ? <p data-testid="whatsapp-solo-admins" className="shrink-0 border-t border-outline/15 bg-surface px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</p> : null}
    </div>
  );
}
