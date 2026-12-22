import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowDownLeft, FileText, Lock, Receipt } from 'lucide-react';
import { formatClock, type LedgerCard, type LedgerLineView } from '@lilachat/shared';
import { Logo } from '../../../ui/Logo';

export const WELCOME = 'Dime si es un adelanto del cliente o un gasto de este servicio, y manda la foto del voucher. Lo leo y te pregunto antes de registrarlo.';
const PRIVACY = 'Solo tú ves esta conversación. El equipo ve el movimiento en Pagos y Gastos.';

const MARK_PX = { header: 38, avatar: 30 } as const;

/** Obrix's mark, the same as the app's header: the window's header and the avatar by each thing it says. */
export function ObrixTile({ size }: { size: keyof typeof MARK_PX }) {
  return <span aria-hidden className="grid shrink-0 place-items-center"><Logo size={MARK_PX[size]} /></span>;
}

/** The window's header (prototype `.mhead`): who it is, that only the person sees it, which service, and `aside` at its end. */
export function ChatHeader({ serviceName, aside }: { serviceName: string; aside?: ReactNode }) {
  return (
    <div className="flex h-11 min-w-0 items-center gap-2.5">
      <ObrixTile size="header" />
      <span className="min-w-0 flex-1">
        <b className="block text-[16px] leading-tight">Obrix</b>
        <span className="block truncate text-[12.5px] text-on-surface-variant">{`Solo tú lo ves · ${serviceName}`}</span>
      </span>
      {aside}
    </div>
  );
}

/** What Obrix says, left, under its name and beside its mark (prototype `.from`). */
function ObrixSays({ children }: { children: ReactNode }) {
  return (
    <div className="flex max-w-[92%] items-end gap-2 self-start">
      <ObrixTile size="avatar" />
      <div className="min-w-0">
        <p className="mb-[3px] ml-1 text-[13px] font-bold">Obrix</p>
        {children}
      </div>
    </div>
  );
}

const THEIR_BUBBLE = 'rounded-[20px] bg-burbuja-ajena px-3.5 py-2 text-[15.5px] leading-[1.4] text-on-burbuja-ajena';

const CARD_ICON = { payment: ArrowDownLeft, expense: Receipt } as const;
const CARD_WHERE = { payment: 'Pagos', expense: 'Gastos' } as const;
const AMOUNT_TONE = { ok: 'text-en-linea', warn: 'text-warning', plain: 'text-on-burbuja-ajena' } as const;

/** What was written (prototype `.mvc`): the movement, its amount, and where it stays for the team. */
function MovementCard({ card, at }: { card: LedgerCard; at: number }) {
  const Icon = CARD_ICON[card.kind];
  return (
    <div data-testid="obrix-cuenta-tarjeta" className="obrix-card-pop w-[285px] max-w-full rounded-[20px] bg-burbuja-ajena px-3.5 pb-2.5 pt-3 text-on-burbuja-ajena">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[11px] bg-surface-variant ${card.kind === 'payment' ? 'text-en-linea' : ''}`}><Icon size={17} /></span>
        <b className="min-w-0 flex-1 text-[15px] leading-tight">{card.title}</b>
        <span className={`flex flex-col items-end whitespace-nowrap text-[15px] font-extrabold tabular-nums ${AMOUNT_TONE[card.tone]}`}>
          {card.amount}
          {card.note ? <em className="text-[11.5px] font-bold not-italic text-warning">{card.note}</em> : null}
        </span>
      </div>
      {card.detail ? <p className="mb-0.5 mt-1.5 text-[12.5px] text-on-surface-variant">{card.detail}</p> : null}
      <time dateTime={new Date(at).toISOString()} className="mt-1.5 block text-[11.5px] text-on-surface-variant">{`${formatClock(new Date(at))} · queda en ${CARD_WHERE[card.kind]}`}</time>
    </div>
  );
}

/** One line of the conversation: what I said (right, my bubble), what Obrix said (left), what it wrote (a card) or a note. */
function Line({ line }: { line: LedgerLineView }) {
  if (line.who === 'note') return <p data-testid="obrix-cuenta-nota" className="px-2 text-center text-[13px] text-on-surface-variant">{line.text}</p>;
  const voucherOnly = Boolean(line.thumb || line.doc) && line.text === 'Voucher';
  if (line.who === 'me') {
    return (
      <div data-testid="obrix-cuenta-mio" className="max-w-[85%] self-end rounded-[20px] rounded-br-[6px] bg-burbuja-propia px-3.5 py-2 text-[15.5px] leading-[1.4] text-on-burbuja-propia">
        {line.thumb ? <img src={line.thumb} alt="Voucher" className={`max-h-[180px] rounded-[14px] object-cover ${voucherOnly ? '' : 'mb-1'}`} /> : null}
        {line.doc ? (
          <span data-testid="obrix-cuenta-pdf-enviado" className={`flex items-center gap-2 rounded-[12px] bg-on-burbuja-propia/10 px-2.5 py-2 text-[14px] font-semibold ${voucherOnly ? '' : 'mb-1'}`}>
            <FileText size={18} aria-hidden="true" />
            <span className="min-w-0 truncate">{line.doc}</span>
          </span>
        ) : null}
        {voucherOnly ? null : line.text}
      </div>
    );
  }
  return <ObrixSays>{line.card ? <MovementCard card={line.card} at={line.at} /> : <div data-testid="obrix-cuenta-obrix" className={THEIR_BUBBLE}>{line.text}</div>}</ObrixSays>;
}

/** The thread (prototype `.list`): the privacy chip, Obrix's welcome until someone speaks, the lines, and Obrix's work. It scrolls to the end. */
export function Thread(props: { lines: readonly LedgerLineView[]; busy: boolean; seconds: number }) {
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [props.lines.length, props.busy]);
  return (
    <div ref={scroll} data-testid="obrix-cuenta-lineas" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-2.5 pt-3.5">
      <p className="flex items-center gap-2 self-center rounded-[14px] bg-surface px-3 py-1.5 text-center text-[12.5px] font-semibold text-on-surface-variant"><Lock size={14} className="shrink-0" />{PRIVACY}</p>
      {props.lines.length === 0 ? <ObrixSays><div data-testid="obrix-cuenta-bienvenida" className={THEIR_BUBBLE}>{WELCOME}</div></ObrixSays> : null}
      {props.lines.map((line) => <Line key={line.key} line={line} />)}
      {props.busy ? <p data-testid="obrix-cuenta-trabajando" className="px-2 text-[13px] text-on-surface-variant">{`Obrix está trabajando… ${Math.max(1, props.seconds)} s`}</p> : null}
    </div>
  );
}
