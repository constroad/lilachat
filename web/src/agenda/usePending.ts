import { useCallback, useEffect, useMemo, useState } from 'react';
import { lineaDePendientes, type AgendaEvent, type AgendaReminder, type Rsvp } from '@lilachat/shared';
import { api } from '../api';

type Line = { recordatorios: AgendaReminder[]; vencidos: AgendaReminder[]; apagados: AgendaReminder[] };

/** What feeds «Pendientes»: the events to come and the line of reminders, asked for together. No polling: again after each answer or change. */
export function usePending(jwt: string) {
  const [events, setEvents] = useState<AgendaEvent[] | null>(null);
  const [line, setLine] = useState<Line | null>(null);
  const [failure, setFailure] = useState('');

  const load = useCallback(async () => {
    const [forEvents, forLine] = await Promise.all([api<{ events: AgendaEvent[] }>('/agenda/events', { jwt }), api<Partial<Line>>('/agenda/linea', { jwt })]);
    if (forEvents.ok) setEvents(forEvents.data.events);
    if (forLine.ok) setLine({ recordatorios: forLine.data.recordatorios ?? [], vencidos: forLine.data.vencidos ?? [], apagados: forLine.data.apagados ?? [] });
    setFailure(!forEvents.ok ? forEvents.message : !forLine.ok ? forLine.message : '');
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => (events && line ? lineaDePendientes({ eventos: events, recordatorios: line.recordatorios, vencidos: line.vencidos, ahora: new Date() }) : null), [events, line]);

  /** At once on screen; the reload brings the real summary. */
  const answer = async (event: AgendaEvent, rsvp: Rsvp) => {
    setEvents((before) => before?.map((one) => (one.id === event.id ? { ...one, myRsvp: rsvp } : one)) ?? before);
    const response = await api(`/agenda/events/${event.id}/rsvp`, { jwt, body: { rsvp } });
    await load();
    if (!response.ok) setFailure(response.message);
  };
  const toggle = async (reminder: AgendaReminder) => {
    const response = await api(`/agenda/reminders/${reminder._id}/toggle`, { jwt, body: { active: !reminder.active } });
    await load();
    if (!response.ok) setFailure(response.message);
  };
  return { events: events ?? [], sections, turnedOff: line?.apagados ?? [], failure, load, answer, toggle };
}
