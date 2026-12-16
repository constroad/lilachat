import { Pressable, Text } from 'react-native';
import { AlarmClock, AlarmClockOff, CalendarDays } from 'lucide-react-native';
import { estadoDelEvento, eventHours, origenDelRecordatorio, reminderMoment, type PendingSection } from '@lilachat/shared';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { FormRow } from '../ui/form/FormCard';
import { Interruptor } from '../ui/Interruptor';

/** Under «Hoy» and «Mañana» the day is already said. */
const saysTheDay = (section: PendingSection) => section === 'hoy' || section === 'manana';

/** An event in «Pendientes»: what, and in one line when, my answer and where. */
export function EventRow({ evento, section, onAbrir }: { evento: AgendaEvent; section: PendingSection; onAbrir: () => void }) {
  const state = estadoDelEvento(evento);
  const when = eventHours(evento, { now: new Date(), dayless: saysTheDay(section) });
  return (
    <FormRow
      testID={`pendiente-evento-${evento.id}`}
      Icon={CalendarDays}
      title={evento.title}
      detail={
        <>
          {`${when} · `}
          <Text className={state.tono === 'pendiente' ? 'font-bold text-primary' : ''}>{state.texto}</Text>
          {evento.location ? ` · ${evento.location}` : ''}
        </>
      }
      chevron
      onPress={onAbrir}
    />
  );
}

type ReminderRowProps = {
  recordatorio: AgendaReminder;
  cuando: Date;
  section: PendingSection;
  agenda: ReadonlyMap<string, string>;
  onAbrir: () => void;
  /** Overdue: another time is picked in its form. */
  onPosponer: () => void;
  onPrender: (active: boolean) => void;
};

/** A reminder in «Pendientes»: what, when it rings and where it comes from. Overdue it is put off; turned off, it has its switch. */
export function ReminderRow(props: ReminderRowProps) {
  const { recordatorio, section } = props;
  const right =
    section === 'vencidos' ? (
      <Pressable testID={`posponer-${recordatorio._id}`} accessibilityRole="button" accessibilityLabel={`Posponer «${recordatorio.title}»`} onPress={props.onPosponer} className="min-h-[44px] justify-center rounded-full border border-outline/25 px-4">
        <Text className="text-[14px] font-bold text-on-surface">Posponer</Text>
      </Pressable>
    ) : section === 'apagados' ? (
      <Interruptor testID={`switch-${recordatorio._id}`} value={recordatorio.active} onValueChange={props.onPrender} />
    ) : undefined;
  return (
    <FormRow
      testID={`pendiente-recordatorio-${recordatorio._id}`}
      Icon={section === 'apagados' ? AlarmClockOff : AlarmClock}
      title={recordatorio.title}
      detail={`${reminderMoment(recordatorio, props.cuando, section, new Date())} · ${origenDelRecordatorio({ chat: recordatorio.chat, agenda: props.agenda })}`}
      right={right}
      chevron={right === undefined}
      onPress={props.onAbrir}
    />
  );
}
