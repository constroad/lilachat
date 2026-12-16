import { useState, type ReactNode } from 'react';
import { AlarmClock, AlarmClockOff, CalendarDays, ChevronRight, ListTodo } from 'lucide-react';
import { estadoDelEvento, eventHours, origenDelRecordatorio, reminderMoment, type AgendaEvent, type AgendaReminder, type PendingSection } from '@lilachat/shared';
import { FormCard, FormLabel, FormRow, RowCircle } from '../ui/form/FormCard';
import { ListSkeleton } from '../ui/ListCard';
import { SETTINGS_SWITCH } from '../ui/SettingsRow';
import { CreateEventOverlay } from './CreateEventPanel';
import { EventDetailSheet } from './EventDetailPane';
import { RetryLine } from './RetryLine';
import { usePending } from './usePending';
import { usePhoneNames } from './usePhoneNames';

/**
 * The line of «Pendientes» on the web (José 20/10; prototype `plista`, 16/12), as the app's: events and
 * reminders by when they are due and, at the end, mine that are turned off. An event opens in a sheet.
 */
export function LineaDePendientes({ jwt, me, onEditarRecordatorio }: { jwt: string; me: string; onEditarRecordatorio: (reminder: AgendaReminder) => void }) {
  const pending = usePending(jwt);
  const { sections, turnedOff, failure, load } = pending;
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AgendaEvent | null>(null);
  const open = pending.events.find((event) => event.id === openId);

  const retry = failure ? <RetryLine testId="pendientes-error" text={failure} onClick={() => void load()} /> : null;
  if (sections === null) return retry ?? <ListSkeleton testId="pendientes-cargando" />;
  const reminder = (one: AgendaReminder, when: Date, section: PendingSection) => (
    <ReminderRow key={`r-${one._id}`} reminder={one} when={when} section={section} onOpen={() => onEditarRecordatorio(one)} onToggle={() => void pending.toggle(one)} />
  );
  return (
    <div className="flex flex-col gap-3">
      {retry}
      {sections.length === 0 && turnedOff.length === 0 ? <NothingPending /> : null}
      {sections.map(({ clave, titulo, items }) => (
        <RowsSection key={clave} name={clave} title={titulo} count={items.length}>
          {items.map((item) => (item.tipo === 'evento' ? <EventRow key={`e-${item.id}`} event={item.evento} section={clave} onOpen={() => setOpenId(item.id)} /> : reminder(item.recordatorio, item.cuando, clave)))}
        </RowsSection>
      ))}
      {turnedOff.length > 0 ? (
        <RowsSection name="apagados" title="Apagados" count={turnedOff.length}>
          {turnedOff.map((one) => reminder(one, new Date(one.startsAt), 'apagados'))}
        </RowsSection>
      ) : null}
      {open ? <EventDetailSheet event={open} me={me} jwt={jwt} onAnswer={(rsvp) => void pending.answer(open, rsvp)} onClose={() => setOpenId(null)} onInvited={() => void load()} onEdit={() => (setOpenId(null), setEditing(open))} /> : null}
      {editing ? <CreateEventOverlay jwt={jwt} editing={editing} onClose={() => setEditing(null)} onCreated={() => (setEditing(null), void load())} /> : null}
    </div>
  );
}

function RowsSection(props: { name: PendingSection; title: string; count: number; children: ReactNode }) {
  return (
    <section data-testid={`seccion-${props.name}`} className="flex flex-col gap-2">
      <FormLabel count={props.count}>{props.title}</FormLabel>
      <FormCard>{props.children}</FormCard>
    </section>
  );
}

/** What, and in one line when, my answer and where. */
function EventRow({ event, section, onOpen }: { event: AgendaEvent; section: PendingSection; onOpen: () => void }) {
  const state = estadoDelEvento(event);
  return (
    <FormRow
      testId={`pendiente-evento-${event.id}`}
      Icon={CalendarDays}
      title={event.title}
      detail={
        <>
          {eventHours(event, { now: new Date(), dayless: section === 'hoy' || section === 'manana' })} · <span className={state.tono === 'pendiente' ? 'font-bold text-primary' : ''}>{state.texto}</span>
          {event.location ? ` · ${event.location}` : ''}
        </>
      }
      chevron
      onClick={onOpen}
    />
  );
}

/** Overdue it is put off; turned off, it has its switch. Both are controls of their own beside the row's button. */
function ReminderRow(props: { reminder: AgendaReminder; when: Date; section: PendingSection; onOpen: () => void; onToggle: () => void }) {
  const { reminder, section } = props;
  const agenda = usePhoneNames();
  const own =
    section === 'vencidos' ? (
      <button type="button" data-testid={`posponer-${reminder._id}`} aria-label={`Posponer «${reminder.title}»`} onClick={props.onOpen} className="min-h-[44px] shrink-0 rounded-full border border-outline/25 px-4 text-sm font-bold hover:bg-background">Posponer</button>
    ) : section === 'apagados' ? (
      <label className="grid h-11 shrink-0 cursor-pointer place-items-center">
        <input type="checkbox" role="switch" aria-label={`Prender «${reminder.title}»`} data-testid={`prender-${reminder._id}`} checked={reminder.active} onChange={props.onToggle} className={SETTINGS_SWITCH} />
      </label>
    ) : null;
  return (
    <div data-testid={`pendiente-recordatorio-${reminder._id}`} className="flex items-center gap-2 pr-4 hover:bg-background/60">
      <button type="button" onClick={props.onOpen} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left">
        <RowCircle Icon={section === 'apagados' ? AlarmClockOff : AlarmClock} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-semibold leading-snug">{reminder.title}</span>
          <span className="block text-[13px] leading-[18px] text-on-surface-variant">{`${reminderMoment(reminder, props.when, section, new Date())} · ${origenDelRecordatorio({ chat: reminder.chat, agenda })}`}</span>
        </span>
        {own ? null : <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />}
      </button>
      {own}
    </div>
  );
}

function NothingPending() {
  return (
    <div data-testid="pendientes-vacio" className="flex flex-col items-center px-6 py-10 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-full bg-primary/10 text-primary"><ListTodo size={28} /></span>
      <p className="mt-4 text-xl font-extrabold">Nada pendiente</p>
      <p className="mt-1 text-[15px] text-on-surface-variant">Los eventos y recordatorios de tus chats aparecen aquí, por cuándo tocan.</p>
    </div>
  );
}
