import { Bell, Plus, UserPlus } from 'lucide-react-native';
import { terminaPorDefecto } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormRow, FormSwitch, FormText } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { Modal } from '../ui/Modal';
import { askToDiscard } from './askToDiscard';
import { GuestsRow } from './GuestsRow';
import { NoteField } from './NoteField';
import { PlaceRow } from './PlaceRow';
import { useEventForm, type EventFormParams } from './useEventForm';
import { WhenRow } from './WhenRow';

const CHAT_AVATAR = 36;

/**
 * A new event, or one of mine being edited (prototype `pevento`, José 16/12): the name first and big,
 * what is optional only if it is added, and «Crear e invitar» at the foot.
 *
 * People invite CONTACTS, not conversations (José): the chat where it lives comes by itself
 * (`useEventForm`). Opened from a chat (`fixedChat`), that is the place. Guests are not edited here:
 * they are the chat's members, and more are added from the event's detail.
 */
export function CreateEventScreen(props: EventFormParams & { visible: boolean }) {
  const form = useEventForm(props);
  const editing = Boolean(props.editando);
  const leave = () => askToDiscard(form, props.onClose);
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={leave}>
      <FormPage
        testID="crear-event"
        onBack={leave}
        backTestID="btn-cerrar-crear"
        title={editing ? 'Editar evento' : 'Nuevo evento'}
        footer={
          <>
            <FormError testID="error-crear" text={form.error} centered />
            <Cta testID="btn-guardar" label={form.saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear e invitar'} disabled={!form.ready} busy={form.saving} onPress={() => void form.submit()} />
          </>
        }
      >
        <EventFields form={form} jwt={props.credential.jwt} />
        {editing ? null : props.fixedChat ? (
          <FormCard>
            <FormRow leading={<Avatar nombre={props.fixedChat.name} tamano={CHAT_AVATAR} />} title={props.fixedChat.name} detail="Invitas a todos los de este chat" />
          </FormCard>
        ) : (
          <FormCard>
            <GuestsRow credential={props.credential} guests={form.guests} onChange={form.setGuests} />
          </FormCard>
        )}
        <FormCard>
          <FormSwitch testID="switch-recordar" Icon={Bell} title="Avisar 1 hora antes" detail="Les llega un recordatorio a todos" value={form.draft.remindGuests} onChange={(remindGuests) => form.change({ remindGuests })} />
          {editing ? null : (
            <FormSwitch testID="switch-invitar" Icon={UserPlus} title="Pueden invitar a otros" detail="Los invitados suman a sus contactos" value={form.draft.guestsCanInvite} onChange={(guestsCanInvite) => form.change({ guestsCanInvite })} />
          )}
        </FormCard>
        {editing ? <TextLink testID="btn-cancelar-evento" label="Cancelar evento" tone="danger" onPress={form.cancelEvent} /> : null}
      </FormPage>
    </Modal>
  );
}

/** What it is, when and where. */
function EventFields({ form, jwt }: { form: ReturnType<typeof useEventForm>; jwt: string }) {
  const { draft, change } = form;
  return (
    <>
      <FormCard>
        <FormText testID="input-titulo" big placeholder="Nombre del evento" value={draft.title} onChangeText={(title) => change({ title })} />
        <NoteField flush testID="input-descripcion" placeholder="¿De qué se trata?" value={draft.description} onChange={(description) => change({ description })} jwt={jwt} />
      </FormCard>
      <FormCard>
        <WhenRow title="Empieza" prefix="cuando" value={draft.startsAt} onChange={(startsAt) => change({ startsAt })} />
        {draft.endsAt ? (
          <WhenRow title="Termina" prefix="termina" value={draft.endsAt} endOf={draft.startsAt} onChange={(endsAt) => change({ endsAt })} onRemove={() => change({ endsAt: null })} />
        ) : (
          <FormRow testID="fila-fin" Icon={Plus} title="Agregar hora de fin" onPress={() => change({ endsAt: terminaPorDefecto(draft.startsAt) })} />
        )}
        <PlaceRow rowTestID="fila-donde" inputTestID="input-lugar" hint="O un enlace de videollamada" placeholder="Dirección o enlace" value={draft.location} onChange={(location) => change({ location })} />
      </FormCard>
    </>
  );
}
