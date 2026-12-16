import { colorDeAutor, formatClock } from '@lilachat/shared';
import { useConversacion } from '../contextoDeLaConversacion';
import type { MensajeEnPantalla } from '../types';
import { CHAT_CARD_FRAME } from './ChatCard';
import { EncuestaEnElChat } from './EncuestaEnElChat';
import { EventoEnElChat } from './EventoEnElChat';
import { RecordatorioEnElChat } from './RecordatorioEnElChat';
import { ChecklistEnElChat } from './ChecklistEnElChat';
import { DebtMovementCard } from '../debts/DebtMovementCard';

/** Las clases de color de autor, escritas enteras para que Tailwind las genere. */
const COLOR_DE_AUTOR = ['', 'text-autor-1', 'text-autor-2', 'text-autor-3', 'text-autor-4', 'text-autor-5', 'text-autor-6'];

/**
 * A poll, an event, a reminder or a checklist published in the chat, on the web (W3c, 20/10): its card
 * instead of the bubble, with who published it over it and the clock at its foot, as the bubbles.
 */
export function TarjetaDelMensaje({ mensaje, mio, conAutor }: { mensaje: MensajeEnPantalla; mio: boolean; conAutor: boolean }) {
  const { nombres } = useConversacion();
  const ref = mensaje.ref!;
  // A debt's movement is its own card, with its frame and its day (José 10/12).
  if (ref.tipo === 'deuda') return <DebtMovementCard message={mensaje} />;
  const senderName = nombres.get(mensaje.senderId) ?? 'Alguien';
  const named = conAutor && !mio;
  return (
    <div data-testid={`tarjeta-${ref.tipo}-${mensaje.seq}`} className={CHAT_CARD_FRAME}>
      {/* A poll's own label says who asked. */}
      {named && ref.tipo !== 'encuesta' ? <p className={`mb-1.5 truncate text-[13px] font-semibold ${COLOR_DE_AUTOR[colorDeAutor(mensaje.senderId)]}`}>{senderName}</p> : null}
      {ref.tipo === 'encuesta' ? <EncuestaEnElChat id={ref.id} author={mio ? { mine: true } : named ? { mine: false, name: senderName } : undefined} /> : ref.tipo === 'evento' ? <EventoEnElChat id={ref.id} /> : ref.tipo === 'checklist' ? <ChecklistEnElChat id={ref.id} /> : <RecordatorioEnElChat id={ref.id} />}
      <p className="mt-1 text-right text-[11px] text-on-surface-variant">{formatClock(mensaje.at)}{mio ? ' · Tú' : ''}</p>
    </div>
  );
}
