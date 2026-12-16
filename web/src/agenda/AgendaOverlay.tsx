import { useState } from 'react';
import { AlarmClock, BarChart3, CalendarDays, Plus, type LucideIcon } from 'lucide-react';
import type { AgendaReminder } from '@lilachat/shared';
import { FillSegments } from '../ui/form/FormActions';
import { FormCard, FormRow } from '../ui/form/FormCard';
import { Overlay, PageTitle } from '../ui/Overlay';
import { LineaDePendientes } from './LineaDePendientes';
import { MisTareas } from './MisTareas';
import { PollList } from './PollsPage';
import { useMyTasks } from './useMyTasks';
import { useTopEscape } from './useTopEscape';

type Tab = 'pendientes' | 'tareas' | 'encuestas';

type Props = {
  jwt: string;
  myUserId: string;
  onClose: () => void;
  onCreateEvent: () => void;
  onCreatePoll: () => void;
  onCreateReminder: () => void;
  onEditarRecordatorio: (reminder: AgendaReminder) => void;
  /** «Mis tareas» (backlog 30): the chat's name as the list shows it, and opening it on the checklist. */
  chatNameOf: (chatId: string) => string;
  onOpenTask: (chatId: string, seq?: number) => void;
};

/**
 * «Pendientes» on the web (José 20/10; prototype `plista`, 16/12): the line of events and reminders, my
 * tasks and the polls, as the app. The «+» at the top right asks what to make, or makes a poll over the polls.
 */
export function AgendaOverlay(props: Props) {
  const { jwt, myUserId } = props;
  const [tab, setTab] = useState<Tab>('pendientes');
  const [choosing, setChoosing] = useState(false);
  const tasks = useMyTasks(jwt);
  const onPolls = tab === 'encuestas';
  const create = (
    <button type="button" data-testid="btn-crear-agenda" aria-label={onPolls ? 'Nueva encuesta' : 'Crear'} title={onPolls ? 'Nueva encuesta' : 'Crear'} onClick={() => (onPolls ? props.onCreatePoll() : setChoosing(true))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface">
      <Plus size={24} />
    </button>
  );

  return (
    <Overlay look="page" tab title="Pendientes" header={<PageTitle title={onPolls ? 'Encuestas' : 'Pendientes'} line="De todos tus chats" action={create} />} onClose={props.onClose} wide>
      <div className="mb-3">
        <FillSegments
          choices={[
            { key: 'pendientes', label: 'Agenda', testId: 'pestana-pendientes' },
            { key: 'tareas', label: tasks.count > 0 ? `Mis tareas · ${tasks.count}` : 'Mis tareas', testId: 'pestana-tareas' },
            { key: 'encuestas', label: 'Encuestas', testId: 'pestana-encuestas' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'pendientes' ? <LineaDePendientes jwt={jwt} me={myUserId} onEditarRecordatorio={props.onEditarRecordatorio} /> : null}
      {tab === 'tareas' ? <MisTareas jwt={jwt} me={myUserId} tasks={tasks} chatNameOf={props.chatNameOf} onOpen={props.onOpenTask} /> : null}
      {tab === 'encuestas' ? <PollList jwt={jwt} me={myUserId} /> : null}
      {choosing ? <CreateSheet {...props} onDismiss={() => setChoosing(false)} /> : null}
    </Overlay>
  );
}

/** «¿Qué quieres crear?»: each kind opens its own page. */
function CreateSheet(props: Pick<Props, 'onCreateEvent' | 'onCreatePoll' | 'onCreateReminder'> & { onDismiss: () => void }) {
  useTopEscape(props.onDismiss);
  const options: { testId: string; title: string; detail: string; Icon: LucideIcon; onClick: () => void }[] = [
    { testId: 'btn-nuevo-evento', title: 'Evento', detail: 'Con invitados y confirmación', Icon: CalendarDays, onClick: props.onCreateEvent },
    { testId: 'btn-nuevo-recordatorio', title: 'Recordatorio', detail: 'Solo para ti, con repetición', Icon: AlarmClock, onClick: props.onCreateReminder },
    { testId: 'btn-nueva-encuesta', title: 'Encuesta', detail: 'Para decidir entre todos', Icon: BarChart3, onClick: props.onCreatePoll },
  ];
  return (
    <Overlay look="sheet" title="¿Qué quieres crear?" onClose={props.onDismiss}>
      <FormCard>
        {options.map((option) => <FormRow key={option.testId} {...option} />)}
      </FormCard>
    </Overlay>
  );
}
