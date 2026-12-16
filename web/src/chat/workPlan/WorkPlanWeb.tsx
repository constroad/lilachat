import { CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { suscribirTarjeta, workPlanSummary, type StageStatus, type WorkPlanSummary, type WorkStage } from '@lilachat/shared';
import { api } from '../../api';
import { ChecklistEnElChat } from '../tarjetas/ChecklistEnElChat';
import { Rise, StatePill, TAB_BODY, TAB_CARD, TAB_SCROLL } from '../../spaces/clients/ClientTabPartsWeb';

const STATUS_LABEL: Record<StageStatus, string> = { done: 'HECHO', in_progress: 'EN PROCESO', pending: 'PENDIENTE' };

/** A channel's checklist by stages (pending 21): read once, and again when any stage changes live. */
export function useWorkPlanWeb(jwt: string, chatId: string, enabled: boolean) {
  const [stages, setStages] = useState<WorkStage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    const response = await api<{ stages: WorkStage[] }>(`/agenda/checklists/stages?chatId=${chatId}`, { jwt });
    setFailed(!response.ok);
    if (response.ok) setStages(response.data.stages);
  }, [jwt, chatId]);
  useEffect(() => {
    setStages(null);
    if (enabled) void reload();
  }, [enabled, reload]);
  const stageIds = stages?.map((one) => one._id).join(',') ?? '';
  useEffect(() => {
    if (!stageIds) return;
    const unsubscribes = stageIds.split(',').map((id) => suscribirTarjeta('checklist', id, () => void reload()));
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }, [stageIds, reload]);
  const summary = useMemo(() => (stages ? workPlanSummary(stages, new Date()) : null), [stages]);
  const start = useCallback(async () => {
    const response = await api<{ stages: number }>('/agenda/checklists/stages', { jwt, body: { chatId } });
    if (!response.ok && response.status !== 409) return response.message;
    await reload();
    return null;
  }, [jwt, chatId, reload]);
  return { stages, summary, failed, start, reload };
}

export type WorkPlanWebState = ReturnType<typeof useWorkPlanWeb>;

/** The «Checklist» tab of a channel on the web (design e2-17, desktop). */
export function WorkPlanWeb({ plan, onOpenTask }: { plan: WorkPlanWebState; onOpenTask: (task: { stageId: string; itemId: string }) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  if (plan.stages === null) return <p className="min-h-0 flex-1 bg-chat-bg pt-10 text-center text-sm text-on-surface-variant">{plan.failed ? 'No se pudo cargar el checklist.' : 'Cargando…'}</p>;
  if (plan.stages.length === 0) {
    return (
      <div data-testid="checklist-de-obra-vacio" className="flex min-h-0 flex-1 flex-col bg-chat-bg items-center justify-center gap-3 px-8 text-center">
        <ClipboardList className="text-primary" size={40} />
        <p className="text-lg font-bold">Para lo que el Portal no registra</p>
        <p className="max-w-md text-sm text-on-surface-variant">El avance de cada servicio (pedidos, despachos, informes, facturas y cobranza) sale solo del Portal: míralo en Servicios. Usa este checklist para lo demás, como permisos, coordinaciones con el cliente u observaciones de obra, con responsable y fecha.</p>
        <button type="button" data-testid="btn-armar-checklist-de-obra" onClick={() => void plan.start().then((message) => setError(message ?? ''))} className="min-h-[44px] rounded-xl bg-primary px-5 font-semibold text-on-primary">
          Armar el checklist de la obra
        </button>
        {error ? <p role="alert" className="text-sm text-error">{error}</p> : null}
      </div>
    );
  }
  const summary = plan.summary!;
  const expanded = open ?? summary.current?.id ?? null;
  return (
    <div data-testid="checklist-de-obra" className={TAB_SCROLL}>
      <div className={TAB_BODY}>
        <Rise index={0}><SummaryWeb summary={summary} /></Rise>
        {/* One UI (José 15/12, prototype `clientTab('checklist')`): one box, the stages as rows with their check. */}
        <Rise index={1} as="section" testId="checklist-caja" className={`${TAB_CARD} px-4 pb-1 pt-4`}>
          <h3 className="text-[15px] font-bold">Checklist del cliente</h3>
          <p className="mb-1.5 mt-0.5 text-[12px] text-on-surface-variant">Solo lo ven los admins</p>
          {summary.stages.map((stage) => {
            const isOpen = expanded === stage.id;
            const done = stage.status === 'done';
            const Mark = done ? CheckCircle2 : Circle;
            return (
              <div key={stage.id} className="border-t border-outline/15">
                <button type="button" data-testid={`etapa-${stage.stage}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : stage.id)} className="flex min-h-[56px] w-full items-center gap-2.5 py-2 text-left">
                  <Mark size={20} className={`shrink-0 ${done ? 'text-primary' : 'text-on-surface-variant'}`} />
                  <span className={`min-w-0 flex-1 ${done ? 'opacity-60' : ''}`}>
                    <span className="block text-[15px] font-semibold">{`${stage.stage}. ${stage.title}`}</span>
                    <span className="block text-[13px] text-on-surface-variant">{stage.total ? `${stage.done} de ${stage.total} ítems completados` : 'Sin tareas todavía'}</span>
                  </span>
                  <StatePill label={STATUS_LABEL[stage.status]} className={done ? 'bg-en-linea/10 text-en-linea' : stage.status === 'in_progress' ? 'bg-primary/10 text-primary' : 'bg-outline/15 text-on-surface-variant'} />
                  {isOpen ? <ChevronDown size={18} className="shrink-0 text-on-surface-variant" /> : <ChevronRight size={18} className="shrink-0 text-on-surface-variant" />}
                </button>
                {isOpen ? <div className="pb-3"><ChecklistEnElChat id={stage.id} onOpenTask={(item) => onOpenTask({ stageId: stage.id, itemId: item.id })} /></div> : null}
              </div>
            );
          })}
        </Rise>
      </div>
    </div>
  );
}

/** The plan at a glance (prototype `.kpi`): figure over its label, in one card. */
function SummaryWeb({ summary }: { summary: WorkPlanSummary }) {
  const cells = [
    { label: 'Etapa actual', value: summary.current?.title ?? 'Terminada', hint: summary.current ? `ETAPA ${summary.current.stage}` : '', tone: '' },
    { label: 'Avance', value: `${summary.percent}%`, hint: `${summary.done} de ${summary.total} ítems`, tone: '' },
    { label: 'Pendientes', value: String(summary.pending), hint: 'en curso', tone: 'text-warning' },
    { label: 'Vencidos', value: String(summary.overdue), hint: summary.overdue ? '¡Acción!' : 'al día', tone: summary.overdue ? 'text-error' : '' },
  ];
  return (
    <div data-testid="resumen-de-obra" className="grid grid-cols-4 rounded-[22px] bg-surface py-3.5 dark:bg-surface-variant">
      {cells.map((cell) => (
        <div key={cell.label} className="px-2 text-center">
          <p className={`font-extrabold tabular-nums ${cell.label === 'Etapa actual' ? 'text-sm' : 'text-xl'} ${cell.tone}`}>{cell.value}</p>
          <p className="text-[12px] text-on-surface-variant">{cell.label}</p>
          {cell.hint ? <p className="text-[11px] text-on-surface-variant">{cell.hint}</p> : null}
        </div>
      ))}
    </div>
  );
}
