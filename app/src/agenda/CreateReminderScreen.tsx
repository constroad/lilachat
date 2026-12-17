import { View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { aQuienSuena, DELETE_AFTER_TEXT, MAX_LOCATION_LENGTH, showsDeleteAfter } from '@lilachat/shared';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormLabel, FormSwitch, FormText } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { Modal } from '../ui/Modal';
import { AdvanceField } from './AdvanceField';
import { askToDiscard } from './askToDiscard';
import { ImagenDeRecordatorio } from './ImagenDeRecordatorio';
import { NoteField } from './NoteField';
import { PlaceRow } from './PlaceRow';
import { RepeatPicker } from './RepeatPicker';
import { useReminderForm, type ReminderFormParams } from './useReminderForm';
import { WhenRow } from './WhenRow';

/**
 * A new reminder, or one being edited (prototype `precord`, José 16/12): what it is about, when and
 * how often, how long before, and where. From a chat it says who will hear it and takes a picture.
 */
export function CreateReminderScreen(props: ReminderFormParams & { visible: boolean }) {
  const { editando, grupo } = props;
  const form = useReminderForm(props);
  const { draft, change } = form;
  const leave = () => askToDiscard(form, props.onClose);
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={leave}>
      <FormPage
        testID="crear-reminder"
        onBack={leave}
        backTestID="btn-cerrar-crear"
        title={editando ? 'Editar recordatorio' : 'Nuevo recordatorio'}
        subtitle={grupo ? aQuienSuena(grupo.kind ?? 'group', grupo.name) : undefined}
        footer={
          <>
            <FormError testID="error-crear" text={form.error} centered />
            <Cta testID="btn-guardar" label={form.saving ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear recordatorio'} disabled={!form.ready} busy={form.saving} onPress={() => void form.submit()} />
          </>
        }
      >
        <FormCard>
          <FormText testID="input-titulo" big placeholder="¿Qué te recordamos?" value={draft.title} onChangeText={(title) => change({ title })} />
          <NoteField flush testID="input-nota" placeholder={grupo ? 'Descripción (opcional)' : 'Nota (opcional)'} value={draft.note} onChange={(note) => change({ note })} jwt={props.credential.jwt} />
          {grupo ? <ImagenDeRecordatorio foto={form.photo} onCambiar={form.setPhoto} actual={form.photoOff ? undefined : editando?.imageUrl} onQuitarActual={form.takePhotoOff} /> : null}
        </FormCard>
        <FormCard>
          <WhenRow title="Cuándo" prefix="cuando" value={draft.startsAt} pastAllowed={draft.recurrence !== 'once'} onChange={(startsAt) => change({ startsAt })} />
          <RepeatPicker recurrence={draft.recurrence} rule={draft.repeat} startsAt={draft.startsAt} onChange={(recurrence, repeat) => change({ recurrence, repeat })} />
          {showsDeleteAfter(draft) ? <FormSwitch testID="switch-eliminar-despues" Icon={Trash2} {...DELETE_AFTER_TEXT} value={draft.deleteAfter} onChange={(deleteAfter) => change({ deleteAfter })} /> : null}
        </FormCard>
        <FormLabel title="Avisar antes" />
        <FormCard>
          <View className="p-4">
            <AdvanceField value={draft.advance} onChange={(advance) => change({ advance })} />
          </View>
        </FormCard>
        <FormCard>
          <PlaceRow rowTestID="fila-ubicacion" inputTestID="input-ubicacion" hint="Dirección o enlace de Google Maps" placeholder="Dirección o enlace de Google Maps" maxLength={MAX_LOCATION_LENGTH} value={draft.location} onChange={(location) => change({ location })} />
        </FormCard>
        {editando ? <TextLink testID="btn-eliminar-recordatorio" label="Eliminar recordatorio" tone="danger" onPress={form.remove} /> : null}
      </FormPage>
    </Modal>
  );
}
