import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, ClipboardCheck } from 'lucide-react-native';
import { myTasks, taskDueLabel, type AgendaChecklist, type MyTask, type MyTaskGroup } from '@lilachat/shared';
import { agendaGet, agendaPost } from './agendaApi';
import { EmptyList, ListLoading, RetryBand, SectionsList, usePullToRefresh } from './listStates';
import { FormCard, FormLabel, FormRow } from '../ui/form/FormCard';
import { useColores } from '../ui/tema';

const GROUP_TITLE: Record<MyTaskGroup['state'], string> = { overdue: 'Atrasadas', today: 'Hoy', upcoming: 'Próximas', none: 'Sin fecha' };

/** «Mis tareas» (backlog 30): what was assigned to me in my chats' checklists; `count` feeds the segment's badge. */
export function useMyTasks(jwt: string, reload: number) {
  const [checklists, setChecklists] = useState<AgendaChecklist[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await agendaGet<{ checklists: AgendaChecklist[] }>('/checklists/mine', jwt);
    if (response.ok) {
      setChecklists(response.data.checklists);
      setFailed(false);
    } else setFailed(true);
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load, reload]);
  const count = checklists?.reduce((total, checklist) => total + checklist.items.length, 0) ?? 0;
  return { checklists, failed, load, count };
}

type Props = { jwt: string; me: string; tasks: ReturnType<typeof useMyTasks>; chatNameOf: (chatId: string) => string; onOpen: (chatId: string, seq?: number) => void };

/**
 * «Mis tareas» in Pendientes (backlog 30, José 21/10; prototype `plista`, 16/12): overdue, today,
 * upcoming and without a date, each task with its checklist and chat; it is ticked from here, and a
 * tap opens the chat on its checklist.
 */
export function MyTasksView(props: Props) {
  const { checklists, failed, load } = props.tasks;
  const [ticking, setTicking] = useState<string | null>(null);
  const refresh = usePullToRefresh(load);
  const tick = async (task: MyTask) => {
    setTicking(task.item.id);
    await agendaPost(`/checklists/${task.checklistId}/items/${task.item.id}/toggle`, props.jwt, {});
    await load();
    setTicking(null);
  };

  const retry = failed ? <RetryBand testID="mis-tareas-error" text="No se pudieron cargar tus tareas. Toca para reintentar." onPress={() => void load()} /> : null;
  if (checklists === null) return retry ?? <ListLoading />;
  const groups = myTasks(checklists, props.me, new Date());
  if (groups.length === 0) {
    return <EmptyList testID="mis-tareas-vacio" Icon={ClipboardCheck} title="No tienes tareas" text="Cuando alguien te ponga a cargo de una tarea de un checklist, aparece aquí." refresh={refresh} />;
  }
  return (
    <SectionsList testID="mis-tareas" refresh={refresh}>
      {groups.map((group) => (
        <View key={group.state} testID={`tareas-${group.state}`} className="gap-2">
          <FormLabel title={GROUP_TITLE[group.state]} count={group.tasks.length} />
          <FormCard>
            {group.tasks.map((task) => (
              <TaskRow
                key={`${task.checklistId}-${task.item.id}`}
                task={task}
                late={group.state === 'overdue'}
                chatName={props.chatNameOf(task.chatId)}
                ticking={ticking}
                onTick={() => void tick(task)}
                onOpen={() => props.onOpen(task.chatId, checklists.find((checklist) => checklist._id === task.checklistId)?.cardSeq)}
              />
            ))}
          </FormCard>
        </View>
      ))}
    </SectionsList>
  );
}

function TaskRow(props: { task: MyTask; late: boolean; chatName: string; ticking: string | null; onTick: () => void; onOpen: () => void }) {
  const { task, late } = props;
  const colors = useColores();
  const done = props.ticking === task.item.id;
  const due = task.item.dueAt ? taskDueLabel(task.item.dueAt, new Date()) : '';
  return (
    <FormRow
      testID={`mi-tarea-${task.item.id}`}
      leading={
        // 44 for a finger in the room of the other rows' circle, so the text starts where theirs does.
        <Pressable testID={`marcar-tarea-${task.item.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Marcar «${task.item.text}» como hecha`} disabled={props.ticking !== null} onPress={props.onTick} className="-mx-1 h-11 w-11 items-center justify-center">
          <View className={`h-[26px] w-[26px] items-center justify-center rounded-full ${done ? 'bg-badge' : `border-2 ${late ? 'border-error' : 'border-on-surface-variant'}`}`}>
            {done ? <Check size={15} color={colors['on-badge']} strokeWidth={3} /> : null}
          </View>
        </Pressable>
      }
      title={task.item.text}
      detail={
        <>
          {due ? <Text className={late ? 'font-bold text-error' : ''}>{due}</Text> : null}
          {`${due ? ' · ' : ''}${task.checklistTitle} · ${props.chatName}`}
        </>
      }
      chevron
      onPress={props.onOpen}
    />
  );
}
