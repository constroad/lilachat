import { useState } from 'react';
import { Check, ChevronRight, ClipboardCheck } from 'lucide-react';
import { myTasks, taskDueLabel, type MyTask, type MyTaskGroup } from '@lilachat/shared';
import { api } from '../api';
import { FormCard, FormLabel } from '../ui/form/FormCard';
import { ListSkeleton } from '../ui/ListCard';
import { RetryLine } from './RetryLine';
import type { useMyTasks } from './useMyTasks';

const GROUP_TITLE: Record<MyTaskGroup['state'], string> = { overdue: 'Atrasadas', today: 'Hoy', upcoming: 'Próximas', none: 'Sin fecha' };

type Props = { jwt: string; me: string; tasks: ReturnType<typeof useMyTasks>; chatNameOf: (chatId: string) => string; onOpen: (chatId: string, seq?: number) => void };

/**
 * «Mis tareas» on the web, like the app (backlog 30; prototype `plista`, 16/12): what was assigned to
 * me, overdue first; ticked from here, and a click opens the chat on its checklist.
 */
export function MisTareas(props: Props) {
  const { checklists, failed, load } = props.tasks;
  const [ticking, setTicking] = useState<string | null>(null);
  const tick = async (task: MyTask) => {
    setTicking(task.item.id);
    await api(`/agenda/checklists/${task.checklistId}/items/${task.item.id}/toggle`, { method: 'POST', jwt: props.jwt });
    await load();
    setTicking(null);
  };

  if (checklists === null) return failed ? <RetryLine text="No se pudieron cargar tus tareas. Reintentar" onClick={() => void load()} /> : <ListSkeleton rows={2} />;
  const groups = myTasks(checklists, props.me, new Date());
  if (groups.length === 0) {
    return (
      <div data-testid="mis-tareas-vacio" className="flex flex-col items-center px-6 py-10 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-primary/10 text-primary"><ClipboardCheck size={28} /></span>
        <p className="mt-4 text-xl font-extrabold">No tienes tareas</p>
        <p className="mt-1 text-[15px] text-on-surface-variant">Cuando alguien te ponga a cargo de una tarea de un checklist, aparece aquí.</p>
      </div>
    );
  }
  return (
    <div data-testid="mis-tareas" className="flex flex-col gap-3">
      {groups.map((group) => (
        <section key={group.state} data-testid={`tareas-${group.state}`} className="flex flex-col gap-2">
          <FormLabel count={group.tasks.length}>{GROUP_TITLE[group.state]}</FormLabel>
          <FormCard>
            {group.tasks.map((task) => <TaskRow key={`${task.checklistId}-${task.item.id}`} view={props} task={task} late={group.state === 'overdue'} ticking={ticking} onTick={tick} />)}
          </FormCard>
        </section>
      ))}
    </div>
  );
}

function TaskRow(props: { view: Props; task: MyTask; late: boolean; ticking: string | null; onTick: (task: MyTask) => Promise<void> }) {
  const { view, task } = props;
  const { item, checklistTitle } = task;
  const seq = view.tasks.checklists?.find((checklist) => checklist._id === task.checklistId)?.cardSeq;
  const done = props.ticking === item.id;
  const due = item.dueAt ? taskDueLabel(item.dueAt, new Date()) : '';
  return (
    <div className="flex items-center gap-2 pl-3 pr-4 hover:bg-background/60">
      <button type="button" data-testid={`marcar-tarea-${item.id}`} aria-label={`Marcar «${item.text}» como hecha`} disabled={props.ticking !== null} onClick={() => void props.onTick(task)} className="group grid h-11 w-11 shrink-0 place-items-center">
        <span className={`grid h-[26px] w-[26px] place-items-center rounded-full ${done ? 'bg-badge text-on-badge' : `border-2 group-hover:border-primary ${props.late ? 'border-error' : 'border-on-surface-variant'}`}`}>{done ? <Check size={15} strokeWidth={3} /> : null}</span>
      </button>
      <button type="button" data-testid={`mi-tarea-${item.id}`} onClick={() => view.onOpen(task.chatId, seq)} className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-2 text-left">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-semibold leading-snug">{item.text}</span>
          <span className="block text-[13px] leading-[18px] text-on-surface-variant">
            {due ? <><span className={props.late ? 'font-bold text-error' : ''}>{due}</span> · </> : null}
            {`${checklistTitle} · ${view.chatNameOf(task.chatId)}`}
          </span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
      </button>
    </div>
  );
}
