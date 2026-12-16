import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarDays, Phone, Video } from 'lucide-react-native';
import { eventHours, resumenDeRsvp, type Rsvp } from '@lilachat/shared';
import { agendaPost, type AgendaEvent } from '../agenda/agendaApi';
import { BotonesDeRsvp } from '../agenda/BotonesDeRsvp';
import { DetalleDeEvento } from '../agenda/DetalleDeEvento';
import { ChatCard, ChatCardError, ChatCardGone, ChatCardPending } from './cards/ChatCard';
import { useChatCard } from './cards/useChatCard';
import { ScheduledCallJoin } from './scheduledCall/ScheduledCallJoin';

/**
 * The event INSIDE the chat (José, 18/10): what, when and where, and the answer right there. Who goes
 * opens its detail. Whoever made it already goes: they are not asked.
 */
export function EventoEnElChat({ eventId, jwt, yo }: { eventId: string; jwt: string; yo: string }) {
  const { value: event, failed, load, put } = useChatCard<AgendaEvent>({ type: 'evento', id: eventId, route: `/events/${eventId}`, field: 'event', jwt });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);

  if (event === null) return <ChatCardGone text="Este evento ya no está disponible." />;
  if (event === undefined) return <ChatCardPending failed={failed} failedText="No se pudo cargar el evento." testID={`evento-reintentar-${eventId}`} onRetry={() => void load()} />;

  /** It shows at once; if the server refuses it, it goes back and says why. */
  const answer = async (rsvp: Rsvp) => {
    if (sending) return;
    setSending(true);
    setError('');
    put({ ...event, myRsvp: rsvp });
    const response = await agendaPost(`/events/${eventId}/rsvp`, jwt, { rsvp });
    setSending(false);
    if (response.ok) return void load();
    put(event);
    setError(response.message ?? 'No se pudo responder. Inténtalo de nuevo.');
  };
  const Icon = event.call ? (event.call.video ? Video : Phone) : CalendarDays;
  return (
    <ChatCard testID={`evento-en-chat-${eventId}`} Icon={Icon} label={event.call ? 'Llamada programada' : 'Evento'} title={event.title} lines={[{ text: eventHours(event, { now: new Date() }) }, { text: event.location }]}>
      {event.call ? <View className="mt-3"><ScheduledCallJoin event={event} video={event.call.video} /></View> : null}
      {event.mio ? null : (
        <View className="mt-3">
          <BotonesDeRsvp eventId={eventId} elegido={event.myRsvp} onResponder={(rsvp) => void answer(rsvp)} />
        </View>
      )}
      <Pressable testID={`evento-quienes-${eventId}`} accessibilityRole="button" accessibilityHint="Abre el detalle del evento" onPress={() => setDetailOpen(true)} className="min-h-[44px] justify-center self-start pr-4">
        <Text className="text-[14px] font-bold text-primary">{resumenDeRsvp(event.rsvpSummary)}</Text>
      </Pressable>
      <ChatCardError text={error} />
      {detailOpen ? <DetalleDeEvento evento={event} credential={{ jwt, userId: yo }} onCerrar={() => setDetailOpen(false)} onResponder={(rsvp) => void answer(rsvp)} onInvitados={() => void load()} /> : null}
    </ChatCard>
  );
}
