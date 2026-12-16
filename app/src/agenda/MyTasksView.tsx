import { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Check, ChevronRight, ClipboardCheck, RotateCw } from 'lucide-react-native';
import { myTasks, taskCountLabel, taskDueLabel, type AgendaChecklist, type MyTask, type MyTaskGroup } from '@lilachat/shared';
import { agendaGet, agendaPost } from './agendaApi';
import { CardRows } from '../ui/CardRows';
import { SECTION_CLASS } from '../ui/oneUi';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';

const GROUP_TITLE: Record<MyTaskGroup['state'], string> = { overdue: 'Atrasadas', today: 'Hoy', upcoming: 'Próximas', none: 'Sin fecha' };
/** Each group's tone, on its ring and its date: late in red, today in amber, the rest neutral. The labels are muted, as in every list. */
const TONE: Record<MyTaskGroup['state'], { ring: string; pill: string; pillText: string }> = {
  overdue: { ring: 'border-error', pill: 'bg-error/10', pillText: 'text-error' },
  today: { ring: 'border-warning', pill: 'bg-warning/10', pillText: 'text-warning' },
  upcoming: { ring: 'border-outline/40', pill: 'bg-surface-variant', pillText: 'text-on-surface-variant' },
  none: { ring: 'border-outline/40', pill: '', pillText: '' },
};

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

/**
 * «Mis tareas» in Pendientes (backlog 30, José 21/10; design
 * `k-04-mis-tareas`): overdue · today · upcoming · no date, each task with
 * its checklist and chat; it is ticked from here, and a tap opens the chat on
 * its checklist.
 */
export function MyTasksView(props: { jwt: string; me: string; tasks: ReturnType<typeof useMyTasks>; chatNameOf: (chatId: string) => string; onOpen: (chatId: string, seq?: number) => void }) {
  const colors = useColores();
  const { checklists, failed, load } = props.tasks;
  const [refreshing, setRefreshing] = useState(false);
  const [ticking, setTicking] = useState<string | null>(null);
  const groups = checklists ? myTasks(checklists, props.me, new Date()) : null;
  const seqOf = (checklistId: string) => checklists?.find((checklist) => checklist._id === checklistId)?.cardSeq;
  const tick = async (task: MyTask) => {
    setTicking(task.item.id);
    await agendaPost(`/checklists/${task.checklistId}/items/${task.item.id}/toggle`, props.jwt, {});
    await load();
    setTicking(null);
  };
  const refresh = <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />;

  if (groups === null) {
    return failed ? (
      <Pressable testID="mis-tareas-error" onPress={() => void load()} className="mx-3 mt-3 min-h-[44px] flex-row items-center gap-2 rounded-2xl bg-error/10 px-4 py-3">
        <RotateCw size={16} color={colors.error} />
        <Text className="flex-1 text-[13px] text-error">No se pudieron cargar tus tareas. Toca para reintentar.</Text>
      </Pressable>
    ) : (
      <View className="mx-3 mt-10 h-[198px] rounded-[26px] bg-surface" />
    );
  }
  if (groups.length === 0) {
    return (
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} refreshControl={refresh}>
        <View className="flex-1 items-center justify-center px-8" testID="mis-tareas-vacio">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <ClipboardCheck size={28} color={colors.primary} />
          </View>
          <Text className="mt-4 text-lg font-semibold text-on-surface">No tienes tareas</Text>
          <Text className="mt-1 text-center text-sm leading-5 text-on-surface-variant">Cuando alguien te ponga a cargo de una tarea de un checklist, aparece aquí.</Text>
        </View>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 96 }} refreshControl={refresh} testID="mis-tareas">
      {groups.map((group) => (
        <View key={group.state} testID={`tareas-${group.state}`}>
          <SectionLabel title={GROUP_TITLE[group.state]} aside={taskCountLabel(group.tasks.length)} />
          <View className={SECTION_CLASS}>
            <CardRows>
              {group.tasks.map((task) => (
                <TaskRow key={`${task.checklistId}-${task.item.id}`} task={task} tone={TONE[group.state]} chatName={props.chatNameOf(task.chatId)} ticking={ticking} onTick={() => void tick(task)} onOpen={() => props.onOpen(task.chatId, seqOf(task.checklistId))} />
              ))}
            </CardRows>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function TaskRow({ task, tone, chatName, ticking, onTick, onOpen }: { task: MyTask; tone: (typeof TONE)[MyTaskGroup['state']]; chatName: string; ticking: string | null; onTick: () => void; onOpen: () => void }) {
  const colors = useColores();
  const done = ticking === task.item.id;
  return (
    <Pressable testID={`mi-tarea-${task.item.id}`} onPress={onOpen} android_ripple={{ color: colors.outline }} className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5">
      {/* As wide as the square icon of the other rows, so the line under it starts at the text. */}
      <Pressable testID={`marcar-tarea-${task.item.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Marcar «${task.item.text}» como hecha`} disabled={ticking !== null} onPress={onTick} className="h-11 w-11 items-center justify-center">
        <View className={`h-[26px] w-[26px] items-center justify-center rounded-full ${done ? 'bg-badge' : `border-2 ${tone.ring}`}`}>
          {done ? <Check size={15} color={colors['on-badge']} strokeWidth={3} /> : null}
        </View>
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{task.item.text}</Text>
        <Text numberOfLines={1} className="mt-0.5 text-[14px] text-on-surface-variant">{`${task.checklistTitle} · ${chatName}`}</Text>
      </View>
      {task.item.dueAt ? (
        <View className={`rounded-full px-2.5 py-1 ${tone.pill}`}>
          <Text className={`text-[12px] font-bold ${tone.pillText}`}>{taskDueLabel(task.item.dueAt, new Date())}</Text>
        </View>
      ) : null}
      <ChevronRight size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
}
