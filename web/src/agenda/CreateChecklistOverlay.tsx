import { useRef, useState } from 'react';
import { Circle, CircleCheck, ListPlus, Pin, Plus } from 'lucide-react';
import { CHECKLIST_LIMITS, draftTaskHint, editDraftTask, NEW_CHECKLIST_TASKS, removeDraftTask, validateChecklist } from '@lilachat/shared';
import { api } from '../api';
import { FormCard, FormHint, FormLabel, FormSwitch, FormText } from '../ui/form/FormCard';
import { AgendaFormPage } from './AgendaFormPage';
import { RemoveButton } from './WhenRowWeb';

type Props = { jwt: string; chatId: string; threadOf?: number; onClose: () => void };

/** What the checklist being written holds and how it goes out. */
function useChecklistForm({ jwt, chatId, threadOf, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [tasks, setTasks] = useState<string[]>([...NEW_CHECKLIST_TASKS]);
  const [othersCanMark, setOthersCanMark] = useState(true);
  const [othersCanAdd, setOthersCanAdd] = useState(true);
  const [pin, setPin] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const send = async () => {
    if (saving) return;
    const valid = validateChecklist({ title, items: tasks });
    if (!valid.ok) return setError(valid.message);
    setSaving(true);
    const place = threadOf === undefined ? { pin } : { hiloDe: threadOf };
    const result = await api<{ id: string }>('/agenda/checklists', { jwt, body: { chatId, title: valid.title, items: valid.items, othersCanMark, othersCanAdd, ...place } });
    setSaving(false);
    if (!result.ok) return setError(result.message ?? 'No se pudo enviar el checklist.');
    onClose();
  };
  const clearing = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setError('');
  };
  return { title, setTitle: clearing(setTitle), tasks, setTasks: clearing(setTasks), count: tasks.filter((task) => task.trim()).length, othersCanMark, setOthersCanMark, othersCanAdd, setOthersCanAdd, pin, setPin, error, saving, send };
}

/**
 * A new checklist in the open chat, on the web (backlog 8, José 21/10; prototype `pcheck`, 16/12): title,
 * tasks and whether the others tick and add. Pinned by default (backlog 30); from a thread
 * (`threadOf`) it stays there, unpinned.
 */
export function CreateChecklistOverlay(props: Props) {
  const form = useChecklistForm(props);
  const titled = Boolean(form.title.trim());
  return (
    <AgendaFormPage
      title="Nuevo checklist"
      changed={titled || form.count > 0}
      saving={form.saving}
      error={form.error}
      action={{ testId: 'btn-enviar-checklist', label: form.saving ? 'Enviando…' : 'Enviar checklist', ready: titled && form.count > 0, onClick: () => void form.send() }}
      onClose={props.onClose}
    >
      <FormCard>
        <FormText testId="checklist-titulo" big autoFocus placeholder="Título del checklist" value={form.title} maxLength={CHECKLIST_LIMITS.title} onChange={(event) => form.setTitle(event.target.value)} />
      </FormCard>
      <FormLabel count={form.count || undefined}>Tareas</FormLabel>
      <Tasks tasks={form.tasks} onChange={form.setTasks} />
      {form.count >= CHECKLIST_LIMITS.items ? <FormHint>{`Un checklist lleva hasta ${CHECKLIST_LIMITS.items} tareas`}</FormHint> : null}
      <FormCard>
        <FormSwitch testId="checklist-marcar" Icon={CircleCheck} title="Los demás pueden marcar" detail="Si lo apagas, solo tú las marcas" value={form.othersCanMark} onChange={form.setOthersCanMark} />
        <FormSwitch testId="checklist-agregar" Icon={ListPlus} title="Los demás pueden agregar" detail="Para sumar lo que falte" value={form.othersCanAdd} onChange={form.setOthersCanAdd} />
        {props.threadOf === undefined ? <FormSwitch testId="checklist-fijar" Icon={Pin} title="Fijar en el chat" detail="Queda arriba de la conversación" value={form.pin} onChange={form.setPin} /> : null}
      </FormCard>
    </AgendaFormPage>
  );
}

/** The tasks, one per row; writing in the last one opens another, and Enter goes to it. */
function Tasks({ tasks, onChange }: { tasks: string[]; onChange: (tasks: string[]) => void }) {
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  return (
    <FormCard>
      {tasks.map((task, index) => {
        const written = Boolean(task.trim());
        const last = index === tasks.length - 1;
        const Mark = written ? Circle : Plus;
        return (
          <label key={index} data-testid={last ? 'checklist-otra-tarea' : undefined} className="flex min-h-[60px] cursor-text items-center gap-3 px-4 focus-within:bg-primary/[0.03]">
            <span className="grid w-9 shrink-0 place-items-center text-on-surface-variant"><Mark size={24} aria-hidden /></span>
            <input
              ref={(field) => void (fields.current[index] = field)}
              data-testid={`checklist-tarea-input-${index}`}
              aria-label={`Tarea ${index + 1}`}
              value={task}
              maxLength={CHECKLIST_LIMITS.item}
              placeholder={draftTaskHint(index, tasks.length)}
              onChange={(event) => onChange(editDraftTask(tasks, index, event.target.value, CHECKLIST_LIMITS.items))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') fields.current[index + 1]?.focus();
              }}
              className="min-h-[56px] min-w-0 flex-1 bg-transparent text-base font-semibold outline-none placeholder:font-medium placeholder:text-on-surface-variant"
            />
            {written ? <RemoveButton label={`Quitar la tarea ${index + 1}`} onClick={() => onChange(removeDraftTask(tasks, index))} className="-mr-2" /> : null}
          </label>
        );
      })}
    </FormCard>
  );
}
