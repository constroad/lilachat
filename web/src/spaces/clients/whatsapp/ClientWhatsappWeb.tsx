import { useEffect, useRef, useState } from 'react';
import { Loader2, MessageCircle, Send, TriangleAlert } from 'lucide-react';
import { whatsappOfferQuestion, WHATSAPP_ADMIN_ONLY, WHATSAPP_TEXT_MAX, type WhatsappChoice } from '@lilachat/shared';
import { TAB_BODY, TAB_SCROLL } from '../ClientTabPartsWeb';
import { answerWhatsappOffer, writeToWhatsapp, type ClientWhatsappView, type WhatsappLogEntry, type WhatsappTarget } from './clientWhatsappStore';

/**
 * The client's WhatsApp group on the web (José 23/12): the banner over the composer that asks an admin whether the
 * channel's new photos and videos go to the group too (it stays until someone answers), and the «WhatsApp» tab with
 * what went and, for an admin, a box to write to the group as the company.
 */
function choiceOf(view: ClientWhatsappView, key: string | null): WhatsappChoice | undefined {
  return view.choices.find((one) => one.key === key) ?? view.choices.find((one) => one.key === view.default_key) ?? view.choices[0];
}

function GroupPicker(props: { choices: readonly WhatsappChoice[]; value: string; onChange: (key: string) => void; testId: string }) {
  if (props.choices.length < 2) return null;
  return (
    <select data-testid={props.testId} aria-label="Grupo de WhatsApp" value={props.value} onChange={(event) => props.onChange(event.target.value)} className="h-9 max-w-full rounded-full bg-on-surface/5 px-3 text-[13px] font-bold text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {props.choices.map((one) => (
        <option key={one.key} value={one.key}>{`${one.group.name} · ${one.label}`}</option>
      ))}
    </select>
  );
}

export function WhatsappOfferBanner(props: { view: ClientWhatsappView | null; target: WhatsappTarget | null }) {
  const { view, target } = props;
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const offer = view?.offer;
  if (!view || !offer || !target) return null;
  const choice = choiceOf(view, key);
  if (!choice) return null;
  const answer = async (kind: 'send' | 'skip') => {
    setBusy(true);
    setError(null);
    const failed = await answerWhatsappOffer(target, { seqs: offer.seqs, answer: kind, ...(kind === 'send' ? { groupKey: choice.key, ...(choice.serviceId ? { serviceId: choice.serviceId } : {}) } : {}) });
    setBusy(false);
    if (failed) setError(failed);
  };
  const sending = offer.sending || busy;
  const problem = error ?? offer.failed;
  return (
    <section data-testid="banner-whatsapp" aria-live="polite" className="mx-3 mb-2 flex flex-col gap-2.5 rounded-[22px] border border-en-linea/30 bg-surface px-4 py-3 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-en-linea/15 text-en-linea">
          <MessageCircle size={19} aria-hidden />
        </span>
        <p className="min-w-0 flex-1 text-[14px] font-bold leading-snug text-on-surface">{whatsappOfferQuestion(offer, choice.group.name)}</p>
      </div>
      {problem ? (
        <p data-testid="banner-whatsapp-error" className="flex items-center gap-1.5 text-[13px] text-error">
          <TriangleAlert size={14} aria-hidden /> {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <GroupPicker choices={view.choices} value={choice.key} onChange={setKey} testId="banner-whatsapp-grupo" />
        <button type="button" data-testid="banner-whatsapp-no" disabled={sending} onClick={() => void answer('skip')} className="h-9 rounded-full px-4 text-[13px] font-bold text-on-surface-variant hover:bg-on-surface/5 disabled:opacity-50">
          No
        </button>
        <button type="button" data-testid="banner-whatsapp-si" disabled={sending} onClick={() => void answer('send')} className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-bold text-on-primary active:scale-[0.975] disabled:opacity-60">
          {sending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Send size={15} aria-hidden />}
          {sending ? 'Enviando…' : problem ? 'Reintentar' : 'Sí, enviar'}
        </button>
      </div>
    </section>
  );
}

const TIME = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function filesLine(entry: WhatsappLogEntry): string {
  const photos = entry.files.filter((one) => one.kind === 'image').length;
  const videos = entry.files.length - photos;
  return [photos ? `${photos} ${photos === 1 ? 'foto' : 'fotos'}` : null, videos ? `${videos} ${videos === 1 ? 'video' : 'videos'}` : null].filter(Boolean).join(' · ');
}

const STATUS_WORD: Record<WhatsappLogEntry['status'], string> = { sending: 'Enviando…', sent: 'Enviado', failed: 'No se pudo enviar' };

function LogEntry(props: { entry: WhatsappLogEntry }) {
  const { entry } = props;
  return (
    <li data-testid={`whatsapp-entrada-${entry.id}`} className="ml-auto flex max-w-[85%] flex-col gap-1 rounded-[20px] rounded-br-md bg-primary/10 px-3.5 py-2.5">
      {entry.kind === 'text' ? <p className="whitespace-pre-wrap break-words text-[15px] text-on-surface">{entry.text}</p> : <p className="text-[15px] font-bold text-on-surface">{filesLine(entry)}</p>}
      <p className="text-[12px] text-on-surface-variant">
        {`${entry.by} · ${entry.group} · ${TIME.format(new Date(entry.at))} · `}
        <span className={entry.status === 'failed' ? 'text-error' : ''}>{STATUS_WORD[entry.status]}</span>
      </p>
      {entry.message ? <p className="text-[12px] text-error">{entry.message}</p> : null}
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
    <div className="shrink-0 border-t border-outline/15 bg-surface px-3 py-2.5">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-on-surface-variant">
          <span>Escribes como la empresa en</span>
          {props.view.choices.length > 1 ? <GroupPicker choices={props.view.choices} value={choice.key} onChange={setKey} testId="whatsapp-grupo" /> : <b className="text-on-surface">{choice.group.name}</b>}
        </div>
        {error ? <p data-testid="whatsapp-error" className="text-[13px] text-error">{error}</p> : null}
        <div className="flex items-end gap-2">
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
            className="max-h-40 min-h-[44px] flex-1 resize-none rounded-[22px] bg-on-surface/5 px-4 py-2.5 text-[15px] text-on-surface outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button type="button" data-testid="whatsapp-enviar" aria-label="Enviar al grupo" disabled={!text.trim() || busy} onClick={() => void send()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-50">
            {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ClientWhatsappTab(props: { view: ClientWhatsappView | null; target: WhatsappTarget | null; onChanged: () => void }) {
  const { view, target } = props;
  const end = useRef<HTMLDivElement | null>(null);
  const count = view?.log.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [count]);
  return (
    <div data-testid="pestana-whatsapp" className="flex min-h-0 flex-1 flex-col">
      <div className={TAB_SCROLL}>
        <div className={TAB_BODY}>
          {view === null ? <p className="pt-10 text-center text-sm text-on-surface-variant">Cargando…</p> : null}
          {view && !view.log.length ? (
            <p data-testid="whatsapp-vacio" className="pt-10 text-center text-[14px] text-on-surface-variant">
              Aquí queda lo que se envía al grupo de WhatsApp del cliente. Pronto también se verá lo que escriben en el grupo.
            </p>
          ) : null}
          {view?.log.length ? <ul className="flex flex-col gap-2 pt-2">{view.log.map((entry) => <LogEntry key={entry.id} entry={entry} />)}</ul> : null}
          <div ref={end} />
        </div>
      </div>
      {view && target && view.can_write ? <WriteBox view={view} target={target} onSent={props.onChanged} /> : null}
      {view && !view.can_write ? <p data-testid="whatsapp-solo-admins" className="shrink-0 border-t border-outline/15 bg-surface px-4 py-3 text-center text-[13px] text-on-surface-variant">{WHATSAPP_ADMIN_ONLY}</p> : null}
    </div>
  );
}
