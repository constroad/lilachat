import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Camera, CheckCircle2, ClipboardList } from 'lucide-react-native';
import { chatScopeId, pendingTasks, taskActionsFor, taskDueLabel, type PendingTask, type WorkStage } from '@lilachat/shared';
import { attachEvidence, toggleTask } from './evidenceUpload';
import { useColores } from '../../ui/tema';
import { RowSeparator, RowTile, Rise, StatePill, TAB_BODY, TAB_CARD, TAB_ROW, TabLabel } from '../../spaces/clients/ClientTabParts';
import { FieldQueueStrip } from '../../spaces/clients/FieldQueueStrip';
import type { OpenTask } from './TaskDetailSheet';

/** Who may tick and photograph a row, and how (José 19/11, design cc-06). */
export type PendingRowAccess = { admin: boolean; yo: string; jwt: string; chatId: string; onChanged: () => void };
type RowAction = 'mark' | 'photo';

/**
 * One open task (José 19/11, design cc-06): the box ticks it and the camera adds its evidence
 * without opening the detail, for whoever may (`taskActionsFor`: a member who is not admin only
 * their own task). The photo goes through the detail's own door (`attachEvidence`, app camera
 * with its stamp; the server shrinks it once).
 */
function PendingRow(props: { task: PendingTask; index: number; now: Date; nameOf: (userId: string) => string; access: PendingRowAccess; onOpen: (task: OpenTask) => void }) {
  const colors = useColores();
  const [busy, setBusy] = useState<RowAction | null>(null);
  const [error, setError] = useState('');
  const { task, access } = props;
  const { canMark } = taskActionsFor({ admin: access.admin, me: access.yo, assignee: task.item.assignee });
  const assignee = task.item.assignee ? props.nameOf(task.item.assignee) : null;
  const run = async (action: RowAction, work: () => Promise<string | null>) => {
    setBusy(action);
    setError('');
    const problem = await work();
    setBusy(null);
    if (problem) setError(problem);
    access.onChanged();
  };
  const ids = { jwt: access.jwt, checklistId: task.stageId, itemId: task.item.id };
  const mark = () => void run('mark', () => toggleTask({ chatId: access.chatId, checklistId: task.stageId, itemId: task.item.id, done: true }));
  const photo = () => void run('photo', () => attachEvidence({ ...ids, chatId: access.chatId, taskText: task.item.text, source: 'camera' }));
  const dueLine = task.item.dueAt ? taskDueLabel(task.item.dueAt, props.now) : null;
  return (
    <Rise index={props.index}>
      {props.index ? <RowSeparator /> : null}
      {/* One UI (José 15/12, prototype `clientTab('pendientes')`): the tinted tile ticks the task where it may. */}
      <View className={TAB_ROW}>
        {canMark ? (
          <Pressable testID={`pendiente-marcar-${task.item.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: false, disabled: busy !== null }} accessibilityLabel={`Marcar «${task.item.text}» como hecha`} disabled={busy !== null} onPress={mark}>
            <RowTile className="bg-primary/10"><View className="h-[22px] w-[22px] rounded-md border-2 border-primary" /></RowTile>
          </Pressable>
        ) : <RowTile className="bg-primary/10"><ClipboardList size={20} color={colors.primary} /></RowTile>}
        <Pressable testID={`pendiente-${props.index}`} onPress={() => props.onOpen({ stageId: task.stageId, itemId: task.item.id })} className="min-w-0 flex-1 py-1">
          <Text className="text-[16px] font-bold text-on-surface" numberOfLines={2}>{task.item.text}</Text>
          <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>
            {dueLine ? <Text className={task.overdue ? 'font-semibold text-error' : ''}>{`${dueLine} · `}</Text> : null}
            {assignee ?? task.stageTitle}
          </Text>
        </Pressable>
        <StatePill label={`Etapa ${task.stage}`} className="bg-outline/15 text-on-surface-variant" />
        {canMark ? (
          <Pressable testID={`pendiente-camara-${task.item.id}`} accessibilityRole="button" accessibilityLabel={`Subir evidencia de «${task.item.text}»`} disabled={busy !== null} onPress={photo} className="h-11 w-11 items-center justify-center rounded-full bg-primary/10">
            {busy === 'photo' ? <ActivityIndicator color={colors.primary} /> : <Camera size={20} color={colors.primary} />}
          </Pressable>
        ) : null}
      </View>
      {error ? <Text accessibilityRole="alert" className="pb-2 pl-[72px] pr-4 text-[12px] text-error">{error}</Text> : null}
    </Rise>
  );
}

/** «Pendientes» of a job's channel (designs e2-17, cc-06): every open task of the plan, overdue first; a tap opens it. */
export function PendingPanel(props: { stages: readonly WorkStage[]; nameOf: (userId: string) => string; access: PendingRowAccess; onOpen: (task: OpenTask) => void }) {
  const colors = useColores();
  const now = new Date();
  const pending = pendingTasks(props.stages, now);
  if (!pending.length) {
    return (
      <View testID="pendientes-de-obra-vacio" className="flex-1 items-center justify-center px-8">
        <CheckCircle2 size={40} color={colors['en-linea']} />
        <Text className="mt-3 text-center text-[17px] font-bold text-on-surface">Nada pendiente</Text>
        <Text className="mt-1 text-center text-[14px] text-on-surface-variant">Las tareas abiertas de todas las etapas aparecen aquí.</Text>
      </View>
    );
  }
  return (
    <ScrollView testID="pendientes-de-obra" contentContainerStyle={TAB_BODY}>
      <FieldQueueStrip serviceId={chatScopeId(props.access.chatId)} />
      <TabLabel>{`${pending.length} pendientes`}</TabLabel>
      <View className={TAB_CARD}>
        {pending.map((task, index) => <PendingRow key={`${task.stageId}-${task.item.id}`} task={task} index={index} now={now} nameOf={props.nameOf} access={props.access} onOpen={props.onOpen} />)}
      </View>
    </ScrollView>
  );
}
