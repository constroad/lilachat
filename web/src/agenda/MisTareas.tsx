import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { myTasks, taskCountLabel, taskDueLabel, type AgendaChecklist, type MyTask, type MyTaskGroup } from '@lilachat/shared';
import { api } from '../api';
import { LIST_ROW, ListCard, ListSkeleton, ROW_LINE, ROW_TITLE, SectionLabel } from '../ui/ListCard';

const GROUP_TITLE: Record<MyTaskGroup['state'], string> = { overdue: 'Atrasadas', today: 'Hoy', upcoming: 'Próximas', none: 'Sin fecha' };
/** Each group's tone in the design (`k-04-mis-tareas`): late in red, today in amber, the rest neutral. */
const TONE: Record<MyTaskGroup['state'], { label: string; ring: string; pill: string }> = {
  overdue: { label: 'text-error', ring: 'border-error', pill: 'bg-error/10 text-error' },
  today: { label: 'text-warning', ring: 'border-warning', pill: 'bg-warning/10 text-warning' },
  upcoming: { label: '', ring: 'border-outline/40', pill: 'bg-surface-variant text-on-surface-variant' },
  none: { label: '', ring: 'border-outline/40', pill: '' },
};

/**
 * «Mis tareas» on the web, like the app (backlog 30; design `k-04-mis-tareas`):
 * what was assigned to me, overdue first; ticked from here, and a click opens
 * the chat on its checklist.
 */
export function MisTareas(props: { jwt: string; me: string; chatNameOf: (chatId: string) => string; onOpen: (chatId: string, seq?: number) => void }) {
  const [checklists, setChecklists] = useState<AgendaChecklist[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ticking, setTicking] = useState<string | null>(null);
  const load = useCallback(async () => {
    const response = await api<{ checklists: AgendaChecklist[] }>('/agenda/checklists/mine', { jwt: props.jwt });
    if (response.ok) {
      setChecklists(response.data.checklists);
      setFailed(false);
    } else setFailed(true);
  }, [props.jwt]);
  useEffect(() => {
    void load();
  }, [load]);
  const tick = async (task: MyTask) => {
    setTicking(task.item.id);
    await api(`/agenda/checklists/${task.checklistId}/items/${task.item.id}/toggle`, { method: 'POST', jwt: props.jwt });
    await load();
    setTicking(null);
  };

  if (checklists === null) return failed ? <button type="button" onClick={() => void load()} className="text-[13px] text-error underline">No se pudieron cargar tus tareas. Reintentar</button> : <ListSkeleton rows={2} />;
  const groups = myTasks(checklists, props.me, new Date());
  if (groups.length === 0) {
    return (
      <div data-testid="mis-tareas-vacio" className="flex flex-col items-center py-8 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-primary/10 text-primary"><ClipboardCheck size={24} /></span>
        <p className="mt-3 font-semibold">No tienes tareas</p>
        <p className="mt-1 text-sm text-on-surface-variant">Cuando alguien te ponga a cargo de una tarea de un checklist, aparece aquí.</p>
      </div>
    );
  }
  return (
    <div data-testid="mis-tareas" className="space-y-3">
      {groups.map((group) => (
        <section key={group.state} data-testid={`tareas-${group.state}`}>
          <SectionLabel tone={TONE[group.state].label} aside={<span className={TONE[group.state].label}>{taskCountLabel(group.tasks.length)}</span>}>{GROUP_TITLE[group.state]}</SectionLabel>
          <ListCard>
            {group.tasks.map((task) => {
              const seq = checklists.find((checklist) => checklist._id === task.checklistId)?.cardSeq;
              return (
                <div key={`${task.checklistId}-${task.item.id}`} className={LIST_ROW}>
                  <button type="button" data-testid={`marcar-tarea-${task.item.id}`} aria-label={`Marcar «${task.item.text}» como hecha`} disabled={ticking !== null} onClick={() => void tick(task)} className="group grid h-11 w-11 shrink-0 place-items-center">
                    <span className={`h-6 w-6 rounded-full ${ticking === task.item.id ? 'bg-badge' : `border-2 ${TONE[group.state].ring} group-hover:border-primary`}`} />
                  </button>
                  <button type="button" data-testid={`mi-tarea-${task.item.id}`} onClick={() => props.onOpen(task.chatId, seq)} className="min-h-[44px] min-w-0 flex-1 text-left">
                    <span className={`block truncate ${ROW_TITLE}`}>{task.item.text}</span>
                    <span className={`block truncate ${ROW_LINE}`}>{`${task.checklistTitle} · ${props.chatNameOf(task.chatId)}`}</span>
                  </button>
                  {task.item.dueAt ? <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${TONE[group.state].pill}`}>{taskDueLabel(task.item.dueAt, new Date())}</span> : null}
                </div>
              );
            })}
          </ListCard>
        </section>
      ))}
    </div>
  );
}
