import { Check, Loader2, Plus, Send, TriangleAlert, X } from 'lucide-react';
import { readableFileName, whatsappOfferQuestion, whatsappPendingLine, WHATSAPP_CAPTION_MAX, WHATSAPP_UNDO_MS, type WhatsappChoice } from '@lilachat/shared';
import { countsOf, type WhatsappAsk } from './useWhatsappAsk';
import { createPortal } from 'react-dom';
import type { MensajeEnPantalla } from '../../../chat/types';
import { useBackCloses } from '../../../pwa/useBackCloses';
import { GroupChooser, WA_FILLED, WhatsappThumb } from './WhatsappPartsWeb';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * Over the composer of a client's channel, for a space's admin (José 23/12, approved prototype): the banner that asks
 * whether the channel's photos, videos and documents go to the client's WhatsApp group — thumbnails to leave some out, an
 * optional message, the group, «Ahora no» and «Enviar N» with 5 s to undo — and the pill of what «Ahora no» left.
 */
const CARD = 'wa-rise mb-[env(safe-area-inset-bottom)] flex max-h-[85vh] w-full max-w-lg flex-col gap-2.5 overflow-y-auto rounded-[28px] bg-surface p-4 shadow-2xl';
const SECONDARY = 'h-9 rounded-full px-3 text-[13.5px] font-bold text-on-surface-variant hover:bg-on-surface/5 disabled:opacity-50';

function UndoRow({ ask }: { ask: WhatsappAsk }) {
  const name = ask.commit?.choice.group.name ?? '';
  return (
    <div className="relative flex items-center gap-2.5 overflow-hidden">
      <span className={`wa-pop grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full ${WA_FILLED}`}>
        <Check size={16} strokeWidth={3} aria-hidden />
      </span>
      <p className="min-w-0 flex-1 text-[14.5px] font-bold text-on-surface">{`Enviando ${ask.picked.length} a «${name}»`}</p>
      <button type="button" data-testid="banner-whatsapp-deshacer" onClick={ask.undo} className="shrink-0 rounded-[10px] px-2 py-1.5 text-[13px] font-extrabold text-primary hover:bg-primary/10">
        Deshacer
      </button>
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-en-linea/50 motion-safe:animate-[vaciar_linear_forwards]" style={{ animationDuration: `${WHATSAPP_UNDO_MS}ms` }} />
    </div>
  );
}

function Caption({ ask, busy }: { ask: WhatsappAsk; busy: boolean }) {
  if (!ask.captionOpen) {
    return (
      <button type="button" data-testid="banner-whatsapp-agregar-mensaje" disabled={busy} onClick={ask.openCaption} className="flex h-[30px] items-center gap-1.5 self-start rounded-full px-2.5 text-[13px] font-bold text-primary hover:bg-primary/10 disabled:opacity-50">
        <Plus size={16} aria-hidden /> Agregar un mensaje (opcional)
      </button>
    );
  }
  return (
    <div className="obrix-card-pop">
      <textarea
        data-testid="banner-whatsapp-mensaje"
        aria-label="Mensaje para el grupo"
        autoFocus
        rows={2}
        maxLength={WHATSAPP_CAPTION_MAX}
        disabled={busy}
        value={ask.text}
        onChange={(event) => ask.setText(event.target.value)}
        placeholder="Mensaje para el grupo, va con lo que envías"
        className="min-h-[44px] w-full resize-none rounded-2xl bg-on-surface/5 px-3 py-2.5 text-[14.5px] leading-snug text-on-surface outline-none placeholder:text-on-surface-variant focus-visible:ring-2 focus-visible:ring-primary"
      />
      <span className="block text-right text-[11.5px] text-on-surface-variant">{`${ask.text.length}/${WHATSAPP_CAPTION_MAX}`}</span>
    </div>
  );
}

function mainLabel(busy: boolean, problem: string | null, count: number): string {
  if (busy) return 'Enviando…';
  return problem ? 'Reintentar' : `Enviar ${count}`;
}

/** «Foto 1», «Video 2», «Archivo 3: Valorización 3.pdf». */
function tileLabel(message: MensajeEnPantalla | undefined, index: number): string {
  if (message?.kind === 'file') return `Archivo ${index + 1}: ${readableFileName(message.media?.fileName)}`;
  return `${message?.kind === 'video' ? 'Video' : 'Foto'} ${index + 1}`;
}

function AskBody({ ask, choice }: { ask: WhatsappAsk; choice: WhatsappChoice }) {
  const busy = ask.serverSending || ask.phase === 'posting';
  const count = ask.picked.length;
  const question = count ? whatsappOfferQuestion(countsOf(ask.picked, ask.bySeq), choice.group.name) : 'Elige al menos una';
  return (
    <>
      <div className="flex items-start gap-3">
        <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full bg-en-linea/15 text-en-linea"><WhatsappIcon size={20} /></span>
        <p className="min-w-0 flex-1 text-[14.5px] font-bold leading-snug text-on-surface">
          {question}
          <small className="mt-0.5 block text-[12.5px] font-semibold text-on-surface-variant">Toca una miniatura para dejarla fuera</small>
        </p>
      </div>
      <div className="-mx-0.5 flex gap-1.5 overflow-x-auto p-0.5 [scrollbar-width:none]">
        {ask.seqs.map((seq, index) => (
          <WhatsappThumb key={seq} testId={`banner-whatsapp-miniatura-${seq}`} message={ask.bySeq.get(seq)} picked={ask.picked.includes(seq)} onToggle={busy ? undefined : () => ask.toggle(seq)} label={tileLabel(ask.bySeq.get(seq), index)} className="h-[58px] w-[58px] rounded-[14px]" />
        ))}
      </div>
      <Caption ask={ask} busy={busy} />
      {ask.problem ? (
        <p data-testid="banner-whatsapp-error" className="flex items-center gap-1.5 text-[13px] font-semibold text-error">
          <TriangleAlert size={14} aria-hidden className="shrink-0" /> {ask.problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <GroupChooser choices={ask.choices} choice={choice} onChange={ask.setGroup} testId="banner-whatsapp-grupo" />
        <span className="flex-1" />
        <button type="button" data-testid="banner-whatsapp-no" disabled={busy} onClick={ask.dismiss} className={SECONDARY}>
          Cancelar
        </button>
        <button type="button" data-testid="banner-whatsapp-si" disabled={busy || !count} onClick={ask.send} className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-extrabold transition-transform active:scale-[0.96] disabled:opacity-50 ${WA_FILLED}`}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />}
          {mainLabel(busy, ask.problem, count)}
        </button>
      </div>
    </>
  );
}

/**
 * The send dialog (José 23/12: «al tocar el mensaje que me salte el modal… quita el banner»): opened only from a
 * photo's menu or the tab's card, over the chat, for an admin. «Cancelar» or a tap outside closes it untouched.
 */
export function WhatsappOfferBanner({ ask }: { ask: WhatsappAsk }) {
  const asking = ask.phase === 'ask';
  useBackCloses(ask.shown && asking, ask.dismiss);
  if (!ask.shown) return null;
  return createPortal(
    <div data-testid="fondo-whatsapp" className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-2.5 sm:items-center sm:p-4" onClick={(event) => {
      event.stopPropagation();
      if (asking) ask.dismiss();
    }}>
      <section role="dialog" aria-modal="true" data-testid="banner-whatsapp" aria-live="polite" aria-label="Enviar al grupo de WhatsApp" onClick={(event) => event.stopPropagation()} className={CARD}>
        {ask.phase === 'undo' ? <UndoRow ask={ask} /> : ask.choice ? <AskBody ask={ask} choice={ask.choice} /> : null}
      </section>
    </div>,
    document.body,
  );
}

/** What «Ahora no» left, centered over the composer (prototype `.pill`): «Enviar» opens the banner with them; × hides it for now. */
export function WhatsappPendingPill({ ask }: { ask: WhatsappAsk }) {
  const pending = ask.pending;
  if (!ask.pillShown || !pending) return null;
  return (
    <div className="flex justify-center px-3 pb-1.5">
      <div data-testid="pildora-whatsapp" className="wa-pill-in flex h-[38px] items-center gap-2 rounded-full bg-surface pl-3 pr-1.5 text-[13px] font-bold text-on-surface shadow-lg">
        <span className="flex">
          {pending.seqs.slice(0, 3).map((seq) => (
            <WhatsappThumb key={seq} message={ask.bySeq.get(seq)} className="-ml-2 h-6 w-6 rounded-lg border-2 border-surface first:ml-0" />
          ))}
        </span>
        <span className="whitespace-nowrap">{whatsappPendingLine(pending.seqs.length)}</span>
        <button type="button" data-testid="pildora-whatsapp-enviar" onClick={() => ask.open(pending.seqs)} className="h-7 rounded-full bg-en-linea/15 px-3 font-extrabold text-en-linea hover:bg-en-linea/25">
          Enviar
        </button>
        <button type="button" data-testid="pildora-whatsapp-ocultar" aria-label="Ocultar" onClick={ask.hidePill} className="grid h-7 w-7 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5">
          <X size={15} aria-hidden />
        </button>
      </div>
    </div>
  );
}
