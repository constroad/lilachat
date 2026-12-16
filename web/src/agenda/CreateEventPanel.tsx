import { Bell, MessagesSquare, Plus, UserPlus } from 'lucide-react';
import { terminaPorDefecto, type AgendaEvent } from '@lilachat/shared';
import { TextLink } from '../ui/form/FormActions';
import { FormCard, FormRow, FormSwitch, FormText } from '../ui/form/FormCard';
import { useConfirm } from '../ui/useConfirm';
import { AgendaFormPage } from './AgendaFormPage';
import { GuestsCard } from './GuestsCard';
import { NoteFieldWeb } from './NoteFieldWeb';
import { PlaceRowWeb } from './PlaceRowWeb';
import type { TargetChat } from './targetChat';
import { useEventFormWeb } from './useEventFormWeb';
import { WhenRowWeb } from './WhenRowWeb';

type Props = {
  jwt: string;
  /** Opened from a chat, the event lives in THAT chat and nobody is asked for. */
  chat?: TargetChat | null;
  /** With an event of mine the page edits it, and can cancel it. */
  editing?: AgendaEvent;
  onClose: () => void;
  onCreated: (chatId: string) => void;
};

/** A new event on the web, or one of mine being edited: the app's form (prototype `pevento`, José 16/12). */
export function CreateEventOverlay({ jwt, chat, editing, onClose, onCreated }: Props) {
  const form = useEventFormWeb({ jwt, fixedChatId: chat?.id, editing, onDone: onCreated });
  const { draft, change, saving } = form;
  const { ask, dialog } = useConfirm();
  const cancel = async () => {
    const sure = await ask({ title: '¿Cancelar el evento?', text: `«${editing?.title}» desaparece de la agenda de todos los invitados.`, confirmLabel: 'Cancelar evento' });
    if (sure) await form.cancelEvent();
  };
  const label = editing ? 'Guardar cambios' : 'Crear e invitar';
  return (
    <AgendaFormPage
      title={editing ? 'Editar evento' : 'Nuevo evento'}
      changed={form.changed}
      saving={saving}
      error={form.error}
      action={{ testId: 'btn-crear-evento', label: saving ? 'Guardando…' : label, ready: form.ready, onClick: () => void form.submit() }}
      onClose={onClose}
    >
      <EventFields form={form} jwt={jwt} />
      {editing ? null : chat ? (
        <FormCard>
          <FormRow Icon={MessagesSquare} title={chat.name ?? 'Esta conversación'} detail="Invitas a todos los de este chat" />
        </FormCard>
      ) : (
        <GuestsCard jwt={jwt} guests={form.guests} onToggle={form.toggleGuest} />
      )}
      <FormCard>
        <FormSwitch testId="evento-recordar" Icon={Bell} title="Avisar 1 hora antes" detail="Les llega un recordatorio a todos" value={draft.remindGuests} onChange={(remindGuests) => change({ remindGuests })} />
        {editing ? null : <FormSwitch testId="evento-invitar" Icon={UserPlus} title="Pueden invitar a otros" detail="Los invitados suman a sus contactos" value={draft.guestsCanInvite} onChange={(guestsCanInvite) => change({ guestsCanInvite })} />}
      </FormCard>
      {editing ? <TextLink testId="btn-cancelar-evento" tone="danger" disabled={saving} onClick={() => void cancel()}>Cancelar evento</TextLink> : null}
      {dialog}
    </AgendaFormPage>
  );
}

/** What it is, when and where. */
function EventFields({ form, jwt }: { form: ReturnType<typeof useEventFormWeb>; jwt: string }) {
  const { draft, change } = form;
  return (
    <>
      <FormCard>
        <FormText testId="titulo-evento" big autoFocus placeholder="Nombre del evento" value={draft.title} onChange={(event) => change({ title: event.target.value })} />
        <NoteFieldWeb testId="descripcion-evento" placeholder="¿De qué se trata?" value={draft.description} onChange={(description) => change({ description })} jwt={jwt} />
      </FormCard>
      <FormCard>
        <WhenRowWeb title="Empieza" rowTestId="fila-empieza" inputTestId="fecha-evento" value={draft.startsAt} onChange={(startsAt) => change({ startsAt })} />
        {draft.endsAt ? (
          <WhenRowWeb title="Termina" rowTestId="fila-termina" inputTestId="fin-evento" value={draft.endsAt} endOf={draft.startsAt} onChange={(endsAt) => change({ endsAt })} onRemove={() => change({ endsAt: null })} />
        ) : (
          <FormRow testId="fila-fin" Icon={Plus} title="Agregar hora de fin" onClick={() => change({ endsAt: terminaPorDefecto(draft.startsAt) })} />
        )}
        <PlaceRowWeb rowTestId="fila-donde" inputTestId="lugar-evento" hint="O un enlace de videollamada" placeholder="Dirección o enlace" value={draft.location} onChange={(location) => change({ location })} />
      </FormCard>
    </>
  );
}
