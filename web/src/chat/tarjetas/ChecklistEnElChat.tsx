import { useState } from 'react';
import { EllipsisVertical, ListChecks } from 'lucide-react';
import { CHECKLIST_LIMITS, canToggleTask, checklistCardLabel, checklistMembers, checklistPermissions, checklistProgress, withoutApps, type AgendaChecklist, type ChecklistItem } from '@lilachat/shared';
import { useConversacion } from '../contextoDeLaConversacion';
import { CardButton, ChatCard, ChatCardError } from './ChatCard';
import { ChecklistOptionsDialog } from './ChecklistOptionsDialog';
import { AddTask, ChecklistTask } from './ChecklistTask';
import { TarjetaCargando, TarjetaConFallo, TarjetaQueNoEsta } from './EstadosDeTarjeta';
import { TaskDialog } from './TaskDialog';
import { useChecklistCard } from './useChecklistCard';

const NO_APPS: ReadonlySet<string> = new Set();

type Props = {
  id: string;
  /** A job's stage (design e2-18): the text opens the task's detail instead of the edit dialog. */
  onOpenTask?: (item: ChecklistItem) => void;
};

/** A checklist in the chat on the web, like the app's (backlog 8, José 21/10): who ticked each task and when, and «Agregar tarea», live for everyone. */
export function ChecklistEnElChat({ id, onOpenTask }: Props) {
  const { jwt, yo, nombres, detalle } = useConversacion();
  const card = useChecklistCard({ id, jwt, me: yo });
  const [editing, setEditing] = useState<ChecklistItem | null>(null);
  /** A snapshot: a live change does not wipe what is being typed. */
  const [options, setOptions] = useState<AgendaChecklist | null>(null);
  const { checklist } = card;

  if (checklist === null) return <TarjetaQueNoEsta texto="Este checklist ya no está disponible." />;
  if (checklist === undefined) return card.failed ? <TarjetaConFallo texto="No se pudo cargar el checklist." onReintentar={() => void card.load()} /> : <TarjetaCargando />;

  const { canAdd } = checklistPermissions({ me: yo, createdBy: checklist.createdBy, othersCanMark: checklist.othersCanMark, othersCanAdd: checklist.othersCanAdd });
  const edit = canAdd ? setEditing : undefined;
  const open = onOpenTask ?? edit;
  const nameOf = (userId: string) => (userId === yo ? 'Tú' : (nombres.get(userId) ?? 'Alguien'));
  const menu = checklist.createdBy === yo ? <CardButton testId="checklist-opciones" label="Editar o eliminar el checklist" Icon={EllipsisVertical} onClick={() => setOptions(checklist)} /> : null;
  return (
    <ChatCard testId={`checklist-${id}`} Icon={ListChecks} label={checklistCardLabel(checklistProgress(checklist.items))} title={checklist.title} aside={menu}>
      <ul className="mt-1">
        {checklist.items.map((item, index) => (
          <ChecklistTask
            key={item.id}
            item={item}
            index={index}
            me={yo}
            nameOf={nameOf}
            canTick={canToggleTask({ me: yo, createdBy: checklist.createdBy, othersCanMark: checklist.othersCanMark, assignee: item.assignee })}
            onTick={() => void card.toggle(item.id)}
            onOpen={open ? () => open(item) : undefined}
            onEdit={edit ? () => edit(item) : undefined}
          />
        ))}
      </ul>
      {canAdd && checklist.items.length < CHECKLIST_LIMITS.items ? <AddTask onAdd={card.add} /> : null}
      <ChatCardError text={card.error} />
      {options ? <ChecklistOptionsDialog checklist={options} onSave={(next) => void card.saveOptions(next)} onDelete={() => void card.remove()} onClose={() => setOptions(null)} /> : null}
      {editing ? <TaskDialog item={editing} members={checklistMembers(withoutApps(nombres, detalle?.appIds ?? NO_APPS), yo)} canRemove={checklist.items.length > 1} onSave={(next) => void card.saveTask(editing.id, next)} onRemove={() => void card.removeTask(editing.id)} onClose={() => setEditing(null)} /> : null}
    </ChatCard>
  );
}
