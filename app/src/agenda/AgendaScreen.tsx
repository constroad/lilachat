import { useState } from 'react';
import { View } from 'react-native';
import { AlarmClock, CalendarDays, type LucideIcon } from 'lucide-react-native';
import type { Credential } from '../auth/credentialStore';
import type { AgendaEvent, AgendaReminder } from './agendaApi';
import { CreateEventScreen } from './CreateEventScreen';
import { CreateReminderScreen } from './CreateReminderScreen';
import { MyTasksView, useMyTasks } from './MyTasksView';
import { PendientesScreen } from './PendientesScreen';
import { FillSegments } from '../ui/form/FormActions';
import { FormCard, FormRow } from '../ui/form/FormCard';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';
import { useAlVolver } from '../ui/useAlVolver';

type AgendaView = 'agenda' | 'tareas';
type Kind = 'event' | 'reminder';
type OpenForm = { kind: 'event'; editing?: AgendaEvent } | { kind: 'reminder'; editing?: AgendaReminder } | null;

const CREATE_OPTIONS: readonly { kind: Kind; label: string; hint: string; Icon: LucideIcon }[] = [
  { kind: 'event', label: 'Evento', hint: 'Con invitados y confirmación', Icon: CalendarDays },
  { kind: 'reminder', label: 'Recordatorio', hint: 'Solo para ti, con repetición', Icon: AlarmClock },
];

type Props = {
  credential: Credential;
  activa: boolean;
  /** The sheet of the header's «+» (`TabsShell` draws the title and the button). */
  choosing: boolean;
  onChoosing: (open: boolean) => void;
  /** Something was made, answered or read again: the tab's counter changes. */
  onCambio?: () => void;
  /** My groups, so an event with the same people goes to the one there is (FL10). */
  grupos?: readonly { id: string; memberIds: readonly string[] }[];
  /** The chat's name as the list shows it, for «Mis tareas». */
  chatNameOf: (chatId: string) => string;
  /** Opens the chat on a task's checklist. */
  onOpenTask: (chatId: string, seq?: number) => void;
};

/**
 * The «Pendientes» tab (José 20/10; prototype `plista`, 16/12): the line of events and reminders, and
 * «Mis tareas» beside it. Both views stay mounted, so going from one to the other does not load again.
 * Making and editing live here: on saving, `reload` goes up and the list is asked for again while it
 * keeps showing what it has.
 */
export function AgendaScreen(props: Props) {
  const { credential, onChoosing } = props;
  const [form, setForm] = useState<OpenForm>(null);
  const [reload, setReload] = useState(0);
  const [view, setView] = useState<AgendaView>('agenda');
  const tasks = useMyTasks(credential.jwt, reload);
  const onSaved = () => setReload((times) => times + 1);
  // What was made from a chat, or by someone else, shows on coming back to the tab.
  useAlVolver(props.activa, onSaved);
  const close = () => setForm(null);

  return (
    <View className="flex-1 bg-background" testID="pantalla-agenda">
      <View className="px-4 pb-1 pt-1">
        <FillSegments
          choices={[
            { key: 'agenda', label: 'Agenda', testID: 'vista-agenda' },
            { key: 'tareas', label: tasks.count > 0 ? `Mis tareas · ${tasks.count}` : 'Mis tareas', testID: 'vista-mis-tareas' },
          ]}
          value={view}
          onChange={setView}
        />
      </View>
      <View className={view === 'agenda' ? 'flex-1' : 'hidden'}>
        <PendientesScreen
          credential={credential}
          recarga={reload}
          onCambio={props.onCambio}
          onEditarEvento={(editing) => setForm({ kind: 'event', editing })}
          onEditarRecordatorio={(editing) => setForm({ kind: 'reminder', editing })}
        />
      </View>
      <View className={view === 'tareas' ? 'flex-1' : 'hidden'}>
        <MyTasksView jwt={credential.jwt} me={credential.userId} tasks={tasks} chatNameOf={props.chatNameOf} onOpen={props.onOpenTask} />
      </View>

      <Sheet visible={props.choosing} onClose={() => onChoosing(false)} testID="hoja-crear-agenda" className="px-3" tone="background">
        <SheetTitle onClose={() => onChoosing(false)}>¿Qué quieres crear?</SheetTitle>
        <FormCard>
          {CREATE_OPTIONS.map(({ kind, label, hint, Icon }) => (
            <FormRow
              key={kind}
              testID={`crear-${kind}`}
              Icon={Icon}
              title={label}
              detail={hint}
              onPress={() => {
                onChoosing(false);
                setForm({ kind });
              }}
            />
          ))}
        </FormCard>
      </Sheet>

      {form?.kind === 'event' ? <CreateEventScreen visible credential={credential} editando={form.editing} grupos={props.grupos} onClose={close} onCreated={onSaved} /> : null}
      {form?.kind === 'reminder' ? <CreateReminderScreen visible credential={credential} editando={form.editing} onClose={close} onCreated={onSaved} /> : null}
    </View>
  );
}
