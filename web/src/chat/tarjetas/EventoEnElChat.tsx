import { useState } from 'react';
import { CalendarDays, Phone, Video } from 'lucide-react';
import { eventHours, resumenDeRsvp, type AgendaEvent, type Rsvp } from '@lilachat/shared';
import { EventDetailSheet } from '../../agenda/EventDetailPane';
import { api } from '../../api';
import { ChoicePills, type Choice } from '../../ui/form/FormActions';
import { useConversacion } from '../contextoDeLaConversacion';
import { ScheduledCallJoin } from '../scheduledCall/ScheduledCallJoin';
import { ChatCard, ChatCardError } from './ChatCard';
import { TarjetaCargando, TarjetaConFallo, TarjetaQueNoEsta } from './EstadosDeTarjeta';
import { useTarjeta } from './useTarjeta';

const rsvpChoices = (eventId: string): Choice<Rsvp>[] => [
  { key: 'yes', label: 'Voy', testId: `rsvp-${eventId}-yes` },
  { key: 'maybe', label: 'Tal vez', testId: `rsvp-${eventId}-maybe` },
  { key: 'no', label: 'No voy', testId: `rsvp-${eventId}-no` },
];

/**
 * The event INSIDE the chat (W3c, 20/10): what, when and where, and the answer right there; who goes opens
 * its detail. Whoever made it is not asked.
 */
export function EventoEnElChat({ id }: { id: string }) {
  const { jwt, yo } = useConversacion();
  const { valor: event, fallo, cargar, reemplazar } = useTarjeta<AgendaEvent>({ tipo: 'evento', id, ruta: `/agenda/events/${id}`, campo: 'event', jwt });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  if (event === null) return <TarjetaQueNoEsta texto="Este evento ya no está disponible." />;
  if (event === undefined) return fallo ? <TarjetaConFallo texto="No se pudo cargar el evento." onReintentar={() => void cargar()} /> : <TarjetaCargando />;

  /** It shows at once; if the server says no, it goes back. */
  const answer = async (rsvp: Rsvp) => {
    if (sending) return;
    setSending(true);
    setError('');
    reemplazar({ ...event, myRsvp: rsvp });
    const response = await api(`/agenda/events/${id}/rsvp`, { jwt, body: { rsvp } });
    setSending(false);
    if (response.ok) return void cargar();
    reemplazar(event);
    setError(response.message);
  };
  const Icon = event.call ? (event.call.video ? Video : Phone) : CalendarDays;
  return (
    <ChatCard testId={`evento-en-chat-${id}`} Icon={Icon} label={event.call ? 'Llamada programada' : 'Evento'} title={event.title} lines={[eventHours(event, { now: new Date() }), event.location]}>
      {event.call ? <ScheduledCallJoin event={event} video={event.call.video} /> : null}
      {event.mio ? null : <div className="mt-3"><ChoicePills grows label="Tu respuesta" choices={rsvpChoices(id)} selected={event.myRsvp ? [event.myRsvp] : []} onPress={(rsvp) => void answer(rsvp)} /></div>}
      <button type="button" data-testid={`evento-quienes-${id}`} title="Ver quiénes van" onClick={() => setDetailOpen(true)} className="flex min-h-[44px] items-center text-left text-sm font-bold text-primary hover:underline">{resumenDeRsvp(event.rsvpSummary)}</button>
      <ChatCardError text={error} />
      {detailOpen ? (
        // React events bubble through the window's portal: they must not reach the message.
        <div onClick={(click) => click.stopPropagation()} onPointerDown={(press) => press.stopPropagation()}>
          <EventDetailSheet event={event} me={yo} jwt={jwt} onInvited={() => void cargar()} onAnswer={(rsvp) => void answer(rsvp)} onClose={() => setDetailOpen(false)} />
        </div>
      ) : null}
    </ChatCard>
  );
}
