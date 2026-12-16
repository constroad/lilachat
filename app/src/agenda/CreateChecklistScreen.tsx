import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Circle, CircleCheck, ListPlus, Pin, Plus } from 'lucide-react-native';
import { CHECKLIST_LIMITS, draftTaskHint, editDraftTask, NEW_CHECKLIST_TASKS, removeDraftTask, validateChecklist } from '@lilachat/shared';
import { Cta } from '../ui/form/FormActions';
import { FormCard, FormError, FormHint, FormLabel, FormSwitch, FormText } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { useTellFocus } from '../ui/form/useFocusedField';
import { Modal } from '../ui/Modal';
import { useColores } from '../ui/tema';
import { agendaPost } from './agendaApi';
import { askToDiscard } from './askToDiscard';
import { RemoveButton } from './WhenRow';

type Props = { visible: boolean; jwt: string; chat: { id: string; name: string }; threadOf?: number; onClose: () => void };

/** What the checklist being written holds and how it goes out. */
function useChecklistForm(props: Props) {
  const [title, setTitle] = useState('');
  const [tasks, setTasks] = useState<string[]>([...NEW_CHECKLIST_TASKS]);
  const [othersCanMark, setOthersCanMark] = useState(true);
  const [othersCanAdd, setOthersCanAdd] = useState(true);
  const [pin, setPin] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const count = tasks.filter((task) => task.trim()).length;

  const submit = async () => {
    if (saving) return;
    const valid = validateChecklist({ title, items: tasks });
    if (!valid.ok) return setError(valid.message);
    setSaving(true);
    const place = props.threadOf === undefined ? { pin } : { hiloDe: props.threadOf };
    const result = await agendaPost('/checklists', props.jwt, { chatId: props.chat.id, title: valid.title, items: valid.items, othersCanMark, othersCanAdd, ...place });
    setSaving(false);
    if (!result.ok) return setError(result.message ?? 'No se pudo enviar el checklist.');
    setTitle('');
    setTasks([...NEW_CHECKLIST_TASKS]);
    setError('');
    props.onClose();
  };
  const clearing = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setError('');
  };
  return { title, setTitle: clearing(setTitle), tasks, setTasks: clearing(setTasks), count, othersCanMark, setOthersCanMark, othersCanAdd, setOthersCanAdd, pin, setPin, error, saving, submit };
}

/**
 * A new checklist in the chat (backlog 8, José 21/10; prototype `pcheck`, 16/12): title, tasks and
 * whether the others tick and add. Always from a chat: a checklist belongs to the people who work on
 * it. It goes pinned by default (backlog 30); from a thread (`threadOf`) it stays there, unpinned.
 */
export function CreateChecklistScreen(props: Props) {
  const form = useChecklistForm(props);
  const titled = Boolean(form.title.trim());
  const ready = titled && form.count > 0;
  const leave = () => askToDiscard({ changed: titled || form.count > 0, saving: form.saving }, props.onClose);
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={leave}>
      <FormPage
        testID="crear-checklist"
        onBack={leave}
        backTestID="btn-cerrar-checklist"
        title="Nuevo checklist"
        footer={
          <>
            <FormError testID="error-checklist" text={form.error} centered />
            <Cta testID="btn-enviar-checklist" label={form.saving ? 'Enviando…' : 'Enviar checklist'} disabled={!ready} busy={form.saving} onPress={() => void form.submit()} />
          </>
        }
      >
        <FormCard>
          <FormText testID="input-checklist-titulo" big placeholder="Título del checklist" value={form.title} maxLength={CHECKLIST_LIMITS.title} onChangeText={form.setTitle} />
        </FormCard>
        <FormLabel title="Tareas" count={form.count || undefined} />
        <Tasks tasks={form.tasks} onChange={form.setTasks} />
        {form.count >= CHECKLIST_LIMITS.items ? <FormHint text={`Un checklist lleva hasta ${CHECKLIST_LIMITS.items} tareas`} /> : null}
        <FormCard>
          <FormSwitch testID="switch-marcar" Icon={CircleCheck} title="Los demás pueden marcar" detail="Si lo apagas, solo tú las marcas" value={form.othersCanMark} onChange={form.setOthersCanMark} />
          <FormSwitch testID="switch-agregar" Icon={ListPlus} title="Los demás pueden agregar" detail="Para sumar lo que falte" value={form.othersCanAdd} onChange={form.setOthersCanAdd} />
          {props.threadOf === undefined ? <FormSwitch testID="switch-fijar" Icon={Pin} title="Fijar en el chat" detail="Queda arriba de la conversación" value={form.pin} onChange={form.setPin} /> : null}
        </FormCard>
      </FormPage>
    </Modal>
  );
}

/** The tasks, one per row; writing in the last one opens another, and «Siguiente» goes to it. */
function Tasks({ tasks, onChange }: { tasks: string[]; onChange: (tasks: string[]) => void }) {
  const colors = useColores();
  const tellFocus = useTellFocus();
  const fields = useRef<(TextInput | null)[]>([]);
  return (
    <FormCard>
      {tasks.map((task, index) => {
        const written = Boolean(task.trim());
        const last = index === tasks.length - 1;
        const Mark = written ? Circle : Plus;
        return (
          <View key={index} className="min-h-[60px] flex-row items-center gap-1 pl-2 pr-4">
            <Pressable testID={last ? 'btn-agregar-tarea' : undefined} accessibilityLabel={last ? 'Agregar tarea' : `Escribir la tarea ${index + 1}`} onPress={() => fields.current[index]?.focus()} className="h-11 w-11 items-center justify-center">
              <Mark size={24} color={colors['on-surface-variant']} />
            </Pressable>
            <TextInput
              ref={(field) => void (fields.current[index] = field)}
              testID={`input-tarea-${index}`}
              accessibilityLabel={`Tarea ${index + 1}`}
              placeholder={draftTaskHint(index, tasks.length)}
              placeholderTextColor={colors['on-surface-variant']}
              value={task}
              maxLength={CHECKLIST_LIMITS.item}
              onChangeText={(text) => onChange(editDraftTask(tasks, index, text, CHECKLIST_LIMITS.items))}
              onFocus={tellFocus}
              returnKeyType={last ? 'done' : 'next'}
              submitBehavior={last ? 'blurAndSubmit' : 'submit'}
              onSubmitEditing={() => fields.current[index + 1]?.focus()}
              className="min-h-[56px] min-w-0 flex-1 text-[16px] font-semibold text-on-surface"
            />
            {written ? <RemoveButton testID={`quitar-tarea-${index}`} label="Quitar la tarea" onPress={() => onChange(removeDraftTask(tasks, index))} /> : null}
          </View>
        );
      })}
    </FormCard>
  );
}
