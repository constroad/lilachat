import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ListPlus, SquareCheckBig } from 'lucide-react';
import { CHECKLIST_LIMITS, type AgendaChecklist } from '@lilachat/shared';
import { Cta, TextLink } from '../../ui/form/FormActions';
import { FormCard, FormStack, FormSwitch, FormText } from '../../ui/form/FormCard';
import { Overlay } from '../../ui/Overlay';
import { useConfirm } from '../../ui/useConfirm';

export type ChecklistEdit = { title: string; othersCanMark: boolean; othersCanAdd: boolean };

/**
 * The checklist's own options on the web, for whoever made it (José, 21/10):
 * title, who ticks and adds, and deleting it after a confirmation.
 */
export function ChecklistOptionsDialog(props: { checklist: AgendaChecklist; onSave: (edit: ChecklistEdit) => void; onDelete: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(props.checklist.title);
  const [othersCanMark, setOthersCanMark] = useState(props.checklist.othersCanMark);
  const [othersCanAdd, setOthersCanAdd] = useState(props.checklist.othersCanAdd);
  const confirm = useConfirm();
  const save = () => {
    props.onSave({ title: title.trim(), othersCanMark, othersCanAdd });
    props.onClose();
  };
  const askToDelete = async () => {
    const sure = await confirm.ask({ title: '¿Eliminar el checklist?', text: 'Se borra para todos los del chat, con sus tareas. No se puede deshacer.', confirmLabel: 'Eliminar' });
    if (!sure) return;
    props.onDelete();
    props.onClose();
  };
  const footer = (
    <div className="flex flex-col">
      <Cta testId="opciones-checklist-guardar" disabled={!title.trim()} onClick={save}>Guardar cambios</Cta>
      <TextLink testId="opciones-checklist-eliminar" tone="danger" onClick={() => void askToDelete()}>Eliminar el checklist</TextLink>
    </div>
  );
  // React events still bubble through a portal: they must not reach the bubble.
  return createPortal(
    <div onClick={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}>
      <Overlay look="sheet" title="Editar checklist" onClose={props.onClose} unsaved={title !== props.checklist.title} footer={footer}>
        <FormStack>
          <FormCard>
            <FormText big testId="opciones-checklist-titulo" placeholder="Título del checklist" value={title} maxLength={CHECKLIST_LIMITS.title} onChange={(event) => setTitle(event.target.value)} />
          </FormCard>
          <FormCard>
            <FormSwitch testId="opciones-switch-marcar" Icon={SquareCheckBig} title="Los demás pueden marcar" detail="Si lo apagas, solo tú las marcas" value={othersCanMark} onChange={setOthersCanMark} />
            <FormSwitch testId="opciones-switch-agregar" Icon={ListPlus} title="Los demás pueden agregar y editar" detail="Responsables, fechas y tareas nuevas" value={othersCanAdd} onChange={setOthersCanAdd} />
          </FormCard>
        </FormStack>
      </Overlay>
      {confirm.dialog}
    </div>,
    document.body,
  );
}
