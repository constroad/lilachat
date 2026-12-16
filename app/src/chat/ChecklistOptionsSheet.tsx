import { useState } from 'react';
import { View } from 'react-native';
import { ListPlus, SquareCheckBig } from 'lucide-react-native';
import { CHECKLIST_LIMITS, type AgendaChecklist } from '@lilachat/shared';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormSwitch, FormText } from '../ui/form/FormCard';
import { Sheet } from '../ui/Sheet';
import { SheetTitle } from '../ui/SheetMenu';
import { Alert } from '../ui/ask/alert';

export type ChecklistEdit = { title: string; othersCanMark: boolean; othersCanAdd: boolean };
type Props = { checklist: AgendaChecklist | null; onSave: (edit: ChecklistEdit) => void; onDelete: () => void; onClose: () => void };

/**
 * The checklist's own options, for whoever made it (José, 21/10: how to edit
 * or delete a checklist): its title, who ticks and adds, and deleting it,
 * confirmed first because it cannot be undone.
 */
export function ChecklistOptionsSheet(props: Props) {
  return (
    <Sheet visible={props.checklist !== null} onClose={props.onClose} testID="hoja-opciones-checklist" className="px-3" dragArea="handle" keyboard="avoid" tone="background">
      <SheetTitle onClose={props.onClose} closeTestID="opciones-checklist-cerrar">Editar checklist</SheetTitle>
      {props.checklist ? <OptionsForm {...props} checklist={props.checklist} /> : null}
    </Sheet>
  );
}

/** Mounted on every opening: it starts from the checklist as it is then. */
function OptionsForm({ checklist, onSave, onDelete, onClose }: Props & { checklist: AgendaChecklist }) {
  const [title, setTitle] = useState(checklist.title);
  const [othersCanMark, setOthersCanMark] = useState(checklist.othersCanMark);
  const [othersCanAdd, setOthersCanAdd] = useState(checklist.othersCanAdd);
  const save = () => {
    onSave({ title: title.trim(), othersCanMark, othersCanAdd });
    onClose();
  };
  const askToDelete = () =>
    Alert.alert('¿Eliminar el checklist?', 'Se borra para todos los del chat, con sus tareas. No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => { onDelete(); onClose(); } },
    ]);
  return (
    <View className="gap-3">
      <FormCard>
        <FormText big testID="opciones-checklist-titulo" placeholder="Título del checklist" value={title} onChangeText={setTitle} maxLength={CHECKLIST_LIMITS.title} />
      </FormCard>
      <FormCard>
        <FormSwitch testID="opciones-switch-marcar" Icon={SquareCheckBig} title="Los demás pueden marcar" detail="Si lo apagas, solo tú las marcas" value={othersCanMark} onChange={setOthersCanMark} />
        <FormSwitch testID="opciones-switch-agregar" Icon={ListPlus} title="Los demás pueden agregar y editar" detail="Responsables, fechas y tareas nuevas" value={othersCanAdd} onChange={setOthersCanAdd} />
      </FormCard>
      <View>
        <Cta testID="opciones-checklist-guardar" label="Guardar cambios" disabled={!title.trim()} onPress={save} />
        <TextLink testID="opciones-checklist-eliminar" label="Eliminar el checklist" tone="danger" onPress={askToDelete} />
      </View>
    </View>
  );
}
