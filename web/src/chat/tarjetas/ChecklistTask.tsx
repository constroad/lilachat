import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { CHECKLIST_LIMITS, formatClock, taskDueLabel, taskDueState, type ChecklistItem } from '@lilachat/shared';
import { RoundCheck } from './RoundCheck';

/** The date pill by state: late in the error tone, today in the accent, later in grey. */
const PILL = { overdue: 'bg-error/10 font-bold text-error', today: 'bg-primary/10 font-semibold text-primary', upcoming: 'bg-background text-on-surface-variant' } as const;

type TaskProps = { item: ChecklistItem; index: number; me: string; nameOf: (userId: string) => string; canTick: boolean; onTick: () => void; /** Without it the text only reads. */ onOpen?: () => void; /** Without it there is no pencil. */ onEdit?: () => void };

/** A task of the card. Two targets (José, 21/10: «está inestable el editar con el marcar»): the circle ticks, the text opens it. */
export function ChecklistTask({ item, index, me, nameOf, canTick, onTick, onOpen, onEdit }: TaskProps) {
  return (
    <li className="group flex items-center">
      <button type="button" data-testid={`checklist-marcar-${index}`} role="checkbox" aria-checked={Boolean(item.doneBy)} aria-label={item.text} disabled={!canTick} title={canTick || !item.assignee ? undefined : `Es de ${nameOf(item.assignee)}: solo esa persona o quien creó el checklist la marca.`} onClick={onTick} className="-ml-[11px] grid h-11 w-11 shrink-0 place-items-center self-start rounded-full hover:bg-background disabled:cursor-default disabled:opacity-40">
        <RoundCheck on={Boolean(item.doneBy)} />
      </button>
      <button type="button" data-testid={`checklist-tarea-${index}`} disabled={!onOpen} onClick={onOpen} title={onEdit ? 'Editar la tarea' : undefined} className="min-h-[44px] min-w-0 flex-1 py-1.5 text-left disabled:cursor-default">
        <span className={`block break-words text-[15px] font-semibold leading-5 ${item.doneBy ? 'text-on-surface-variant line-through' : ''}`}>{item.text}</span>
        {item.doneBy && item.doneAt ? (
          <span className="block text-[12px] text-on-surface-variant">{`Hecha por ${item.doneBy === me ? 'ti' : nameOf(item.doneBy)} · ${formatClock(item.doneAt)}`}</span>
        ) : (
          <TaskMetaLine item={item} name={item.assignee ? nameOf(item.assignee) : null} />
        )}
      </button>
      {onEdit ? (
        <button type="button" data-testid={`checklist-editar-${index}`} aria-label={`Responsable y fecha de «${item.text}»`} onClick={onEdit} className="-mr-2 grid h-11 w-9 shrink-0 place-items-center rounded-full text-on-surface-variant opacity-60 hover:bg-background hover:opacity-100 group-hover:opacity-100">
          <Pencil size={15} />
        </button>
      ) : null}
    </li>
  );
}

/** Under a pending task (design `k-03`): who does it and the date as a pill. */
function TaskMetaLine({ item, name }: { item: ChecklistItem; name: string | null }) {
  const now = new Date();
  const state = taskDueState(item, now);
  const pill = state === 'overdue' || state === 'today' || state === 'upcoming' ? PILL[state] : null;
  return (
    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px]">
      <span className={name ? '' : 'text-on-surface-variant/70'}>{name ?? 'Sin responsable'}</span>
      {pill && item.dueAt ? <span className={`rounded-full px-2 py-px text-[11px] ${pill}`}>{taskDueLabel(item.dueAt, now)}</span> : null}
    </span>
  );
}

/** «Agregar tarea», and the field it turns into. */
export function AddTask({ onAdd }: { onAdd: (text: string) => Promise<boolean> }) {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <button type="button" data-testid="checklist-agregar" onClick={() => setText('')} className="flex min-h-[44px] w-full items-center gap-2.5 text-left text-[15px] font-bold text-primary hover:underline">
        <Plus size={22} /> Agregar tarea
      </button>
    );
  }
  return (
    <form className="flex items-center gap-2 py-1.5" onSubmit={(event) => { event.preventDefault(); void onAdd(text).then((added) => added && setText(null)); }}>
      <input data-testid="checklist-nueva-tarea" aria-label="Nueva tarea" autoFocus value={text} maxLength={CHECKLIST_LIMITS.item} onChange={(event) => setText(event.target.value)} placeholder="Nueva tarea" className="h-11 min-w-0 flex-1 rounded-full bg-background px-4 text-[15px] outline-none placeholder:text-on-surface-variant focus:ring-2 focus:ring-primary/40" />
      <button type="submit" className="h-11 shrink-0 rounded-full bg-on-surface px-4 text-sm font-extrabold text-surface">Agregar</button>
    </form>
  );
}
