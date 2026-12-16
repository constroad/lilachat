import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { EllipsisVertical, ListChecks } from 'lucide-react-native';
import { CHECKLIST_LIMITS, canToggleTask, checklistCardLabel, checklistPermissions, checklistProgress, type AgendaChecklist, type ChecklistItem } from '@lilachat/shared';
import { useColores } from '../ui/tema';
import { ChatCard, ChatCardError, ChatCardGone, ChatCardPending } from './cards/ChatCard';
import { AddTask, ChecklistTask } from './cards/ChecklistTask';
import { useChecklistCard } from './cards/useChecklistCard';
import { ChecklistOptionsSheet } from './ChecklistOptionsSheet';
import { TaskSheet, type ChecklistMember } from './TaskSheet';

type Props = {
  checklistId: string;
  jwt: string;
  yo: string;
  nameOf: (userId: string) => string;
  members: readonly ChecklistMember[];
  /** A job's stage (design e2-18): the text opens the task's detail instead of the edit sheet. */
  onOpenTask?: (item: ChecklistItem) => void;
};

/** A checklist in the chat, like Telegram's (backlog 8, José 21/10): who ticked each task and when, and «Agregar tarea», live for everyone. */
export function ChecklistEnElChat(props: Props) {
  const { checklistId, yo } = props;
  const card = useChecklistCard({ id: checklistId, jwt: props.jwt, me: yo });
  const [editing, setEditing] = useState<ChecklistItem | null>(null);
  /** What the options sheet edits: a snapshot, so a live change does not wipe what is being typed. */
  const [options, setOptions] = useState<AgendaChecklist | null>(null);
  const { checklist } = card;

  if (checklist === null) return <ChatCardGone text="Este checklist ya no está disponible." />;
  if (checklist === undefined) return <ChatCardPending failed={card.failed} failedText="No se pudo cargar el checklist." testID={`checklist-reintentar-${checklistId}`} onRetry={() => void card.load()} />;

  const { canAdd } = checklistPermissions({ me: yo, createdBy: checklist.createdBy, othersCanMark: checklist.othersCanMark, othersCanAdd: checklist.othersCanAdd });
  const openTask = props.onOpenTask ?? (canAdd ? setEditing : undefined);
  return (
    <ChatCard testID={`checklist-${checklistId}`} Icon={ListChecks} label={checklistCardLabel(checklistProgress(checklist.items))} title={checklist.title} aside={checklist.createdBy === yo ? <OptionsButton onPress={() => setOptions(checklist)} /> : null}>
      <View className="mt-1">
        {checklist.items.map((item, index) => (
          <ChecklistTask
            key={item.id}
            item={item}
            index={index}
            me={yo}
            nameOf={props.nameOf}
            canTick={canToggleTask({ me: yo, createdBy: checklist.createdBy, othersCanMark: checklist.othersCanMark, assignee: item.assignee })}
            canEdit={canAdd}
            onTick={() => void card.toggle(item.id)}
            onOpen={openTask ? () => openTask(item) : undefined}
          />
        ))}
        {canAdd && checklist.items.length < CHECKLIST_LIMITS.items ? <AddTask onAdd={card.add} /> : null}
      </View>
      <ChatCardError text={card.error} />
      <ChecklistOptionsSheet checklist={options} onSave={(edit) => void card.saveOptions(edit)} onDelete={() => void card.remove()} onClose={() => setOptions(null)} />
      <TaskSheet item={editing} members={props.members} canRemove={checklist.items.length > 1} onSave={(edit) => editing && void card.saveTask(editing.id, edit)} onRemove={() => editing && void card.removeTask(editing.id)} onClose={() => setEditing(null)} />
    </ChatCard>
  );
}

function OptionsButton({ onPress }: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="checklist-opciones" accessibilityRole="button" accessibilityLabel="Editar o eliminar el checklist" hitSlop={8} onPress={onPress} className="-my-2 -mr-2 h-9 w-9 items-center justify-center rounded-full">
      <EllipsisVertical size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
}
