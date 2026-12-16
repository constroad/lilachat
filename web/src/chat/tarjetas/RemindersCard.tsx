import { useCallback, useEffect, useState } from 'react';
import { AlarmClock, ChevronRight } from 'lucide-react';
import { suscribirTarjeta, whenItRings, type AgendaReminder } from '@lilachat/shared';
import { api } from '../../api';
import { LIST_ROW, ListCard, RowTile, SectionLabel } from '../../ui/ListCard';

/**
 * The chat's reminders in its info on the web, like the app's `RecordatoriosDelGrupo` (José 27/11: a channel's
 * detail did not list the reminders added there). Everyone in the chat reads them; whoever can manage them (in a
 * group, its admins) opens one to edit it. Live: a change to one reads the list again.
 */
export function RemindersCard(props: { chatId: string; jwt: string; onEdit?: (reminder: AgendaReminder) => void }) {
  const [reminders, setReminders] = useState<AgendaReminder[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await api<{ reminders: AgendaReminder[] }>(`/agenda/reminders/del-chat/${props.chatId}`, { method: 'GET', jwt: props.jwt });
    if (response.ok) {
      setReminders(response.data.reminders);
      setFailed(false);
    } else setFailed(true);
  }, [props.chatId, props.jwt]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const stops = (reminders ?? []).map((reminder) => suscribirTarjeta('recordatorio', reminder._id, () => void load()));
    return () => stops.forEach((stop) => stop());
  }, [reminders, load]);

  if (failed) return <p className="px-2.5 text-[13px] text-on-surface-variant">No se pudieron cargar los recordatorios.</p>;
  if (!reminders?.length) return null;
  return (
    <section data-testid="tarjeta-recordatorios">
      <SectionLabel aside={<span>{reminders.length}</span>}>Recordatorios del chat</SectionLabel>
      <ListCard>
        {reminders.map((reminder) => (
          <ReminderRow key={reminder._id} reminder={reminder} onEdit={props.onEdit} />
        ))}
      </ListCard>
    </section>
  );
}

function ReminderRow({ reminder, onEdit }: { reminder: AgendaReminder; onEdit?: (reminder: AgendaReminder) => void }) {
  return (
    <button type="button" data-testid={`recordatorio-del-chat-${reminder._id}`} disabled={!onEdit} onClick={() => onEdit?.(reminder)} title={onEdit ? 'Editar el recordatorio' : undefined} className={`${LIST_ROW} hover:bg-background disabled:cursor-default disabled:hover:bg-transparent`}>
      {reminder.imageUrl ? (
        <img src={reminder.imageUrl} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-[15px] object-cover" />
      ) : (
        <RowTile tone="reminder" Icon={AlarmClock} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-bold leading-6">{reminder.title}</span>
        <span className="block truncate text-sm text-on-surface-variant">{whenItRings(reminder)}</span>
      </span>
      {onEdit ? <ChevronRight size={20} className="shrink-0" /> : null}
    </button>
  );
}
