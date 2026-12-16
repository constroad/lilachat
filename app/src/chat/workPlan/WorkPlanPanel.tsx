import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList } from 'lucide-react-native';
import type { StageStatus, StageSummary, WorkPlanSummary } from '@lilachat/shared';
import { ChecklistEnElChat } from '../ChecklistEnElChat';
import type { ChecklistMember } from '../TaskSheet';
import { useColores } from '../../ui/tema';
import { Rise, StatePill, TAB_BODY, TAB_CARD } from '../../spaces/clients/ClientTabParts';
import type { WorkPlan } from './useWorkPlan';
import type { OpenTask } from './TaskDetailSheet';

const STATUS_LABEL: Record<StageStatus, string> = { done: 'HECHO', in_progress: 'EN PROCESO', pending: 'PENDIENTE' };

type Props = { plan: WorkPlan; jwt: string; yo: string; nameOf: (userId: string) => string; members: readonly ChecklistMember[]; onStartFailed: (message: string) => void; onOpenTask: (task: OpenTask) => void };

/** The «Checklist» tab of a channel (design e2-17): the plan at a glance and its stages, each one opening its tasks. */
export function WorkPlanPanel(props: Props) {
  const { plan } = props;
  const [open, setOpen] = useState<string | null>(null);
  if (plan.stages === null) return <View className="flex-1 items-center justify-center">{plan.failed ? <Text className="text-on-surface-variant">No se pudo cargar el checklist.</Text> : <ActivityIndicator />}</View>;
  if (plan.stages.length === 0) return <EmptyPlan starting={plan.starting} onStart={() => void plan.start().then((message) => message && props.onStartFailed(message))} />;
  const summary = plan.summary!;
  const expanded = open ?? summary.current?.id ?? null;
  return (
    <ScrollView testID="checklist-de-obra" keyboardShouldPersistTaps="handled" contentContainerStyle={TAB_BODY}>
      <Rise index={0}><SummaryCard summary={summary} /></Rise>
      {/* One UI (José 15/12, prototype `clientTab('checklist')`): one box, the stages as rows with their check. */}
      <Rise index={1} testID="checklist-caja" className={`${TAB_CARD} px-4 pb-1 pt-4`}>
        <Text className="text-[15px] font-bold text-on-surface">Checklist del cliente</Text>
        <Text className="mb-1.5 mt-0.5 text-[12px] text-on-surface-variant">Solo lo ven los admins</Text>
        {summary.stages.map((stage) => (
          <View key={stage.id} className="border-t border-outline/15">
            <StageRow stage={stage} open={expanded === stage.id} onPress={() => setOpen(expanded === stage.id ? '' : stage.id)} />
            {expanded === stage.id ? (
              <View className="pb-2">
                <ChecklistEnElChat checklistId={stage.id} jwt={props.jwt} yo={props.yo} nameOf={props.nameOf} members={props.members} onOpenTask={(item) => props.onOpenTask({ stageId: stage.id, itemId: item.id })} />
              </View>
            ) : null}
          </View>
        ))}
      </Rise>
    </ScrollView>
  );
}

/** The plan at a glance (prototype `.kpi`): figure over its label, in one card. */
function SummaryCard({ summary }: { summary: WorkPlanSummary }) {
  const cells = [
    { label: 'Etapa actual', value: summary.current?.title ?? 'Terminada', hint: summary.current ? `ETAPA ${summary.current.stage}` : '', tone: 'text-on-surface' },
    { label: 'Avance', value: `${summary.percent}%`, hint: `${summary.done} de ${summary.total} ítems`, tone: 'text-on-surface' },
    { label: 'Pendientes', value: String(summary.pending), hint: 'en curso', tone: 'text-warning' },
    { label: 'Vencidos', value: String(summary.overdue), hint: summary.overdue ? '¡Acción!' : 'al día', tone: summary.overdue ? 'text-error' : 'text-on-surface' },
  ];
  return (
    <View testID="resumen-de-obra" className="flex-row rounded-[22px] bg-surface py-3.5">
      {cells.map((cell) => (
        <View key={cell.label} className="flex-1 items-center px-1">
          <Text className={`text-center font-extrabold ${cell.label === 'Etapa actual' ? 'text-[14px]' : 'text-[20px]'} ${cell.tone}`} numberOfLines={2}>{cell.value}</Text>
          <Text className="text-center text-[12px] text-on-surface-variant">{cell.label}</Text>
          {cell.hint ? <Text className="text-center text-[11px] text-on-surface-variant">{cell.hint}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** A stage (prototype: a check or a circle, its name; done ones at .6): its tasks, state and chevron. */
function StageRow({ stage, open, onPress }: { stage: StageSummary; open: boolean; onPress: () => void }) {
  const colors = useColores();
  const done = stage.status === 'done';
  const Chevron = open ? ChevronDown : ChevronRight;
  const Mark = done ? CheckCircle2 : Circle;
  return (
    <Pressable testID={`etapa-${stage.stage}`} onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }} className="min-h-[56px] flex-row items-center gap-2.5 py-2">
      <Mark size={20} color={done ? colors.primary : colors['on-surface-variant']} />
      <View className={`min-w-0 flex-1 ${done ? 'opacity-60' : ''}`}>
        <Text className="text-[15px] font-semibold text-on-surface" numberOfLines={2}>{`${stage.stage}. ${stage.title}`}</Text>
        <Text className="text-[13px] text-on-surface-variant">{stage.total ? `${stage.done} de ${stage.total} ítems completados` : 'Sin tareas todavía'}</Text>
      </View>
      <StatePill label={STATUS_LABEL[stage.status]} className={done ? 'bg-en-linea/10 text-en-linea' : stage.status === 'in_progress' ? 'bg-primary/10 text-primary' : 'bg-outline/15 text-on-surface-variant'} />
      <Chevron size={18} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

function EmptyPlan(props: { starting: boolean; onStart: () => void }) {
  const colors = useColores();
  return (
    <View testID="checklist-de-obra-vacio" className="flex-1 items-center justify-center px-8">
      <ClipboardList size={40} color={colors.primary} />
      <Text className="mt-3 text-center text-[18px] font-bold text-on-surface">Para lo que el Portal no registra</Text>
      <Text className="mt-1 text-center text-[14px] text-on-surface-variant">El avance de cada servicio (pedidos, despachos, informes, facturas y cobranza) sale solo del Portal: míralo en Servicios. Usa este checklist para lo demás, como permisos, coordinaciones con el cliente u observaciones de obra, con responsable y fecha.</Text>
      <Pressable testID="btn-armar-checklist-de-obra" disabled={props.starting} onPress={props.onStart} className="mt-5 min-h-[48px] flex-row items-center justify-center rounded-2xl bg-primary px-6">
        {props.starting ? <ActivityIndicator color={colors['on-primary']} /> : <Text className="text-[16px] font-semibold text-on-primary">Armar el checklist de la obra</Text>}
      </Pressable>
    </View>
  );
}
