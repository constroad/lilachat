import { ImagePlus, Trash2 } from 'lucide-react';
import { aQuienSuena, DELETE_AFTER_TEXT, MAX_LOCATION_LENGTH, showsDeleteAfter, type AgendaReminder } from '@lilachat/shared';
import { TextLink } from '../ui/form/FormActions';
import { FormCard, FormLabel, FormSwitch, FormText, RowCircle } from '../ui/form/FormCard';
import { useConfirm } from '../ui/useConfirm';
import { AdvanceFieldWeb } from './AdvanceFieldWeb';
import { AgendaFormPage } from './AgendaFormPage';
import { deleteReminderText } from './formularioDeRecordatorio';
import { NoteFieldWeb } from './NoteFieldWeb';
import { PlaceRowWeb } from './PlaceRowWeb';
import { RepeatPickerWeb } from './RepeatPickerWeb';
import { useReminderFormWeb } from './useReminderFormWeb';
import { RemoveButton, WhenRowWeb } from './WhenRowWeb';

export { aValorLocal, validarRecordatorio } from './formularioDeRecordatorio';

type ReminderChat = { id: string; name?: string | null; kind: 'direct' | 'group' | 'notas' };
type Props = { jwt: string; chat: ReminderChat | null; editando?: AgendaReminder; onClose: () => void; onGuardado: () => void };

/** A new reminder on the web, or one being edited (W3c, 20/10; prototype `precord`, José 16/12): the app's form. */
export function CrearRecordatorio({ jwt, chat, editando, onClose, onGuardado }: Props) {
  const form = useReminderFormWeb({ jwt, chatId: chat?.id, editing: editando, onSaved: onGuardado });
  const { draft, change, saving } = form;
  // José 27/11: asked with the app's own dialog; the browser's confirm froze the tab.
  const { ask, dialog } = useConfirm();
  const remove = async () => {
    if (await ask({ title: '¿Eliminar el recordatorio?', text: deleteReminderText(chat), confirmLabel: 'Eliminar' })) await form.remove();
  };
  const label = editando ? 'Guardar cambios' : 'Crear recordatorio';
  return (
    <AgendaFormPage
      title={editando ? 'Editar recordatorio' : 'Nuevo recordatorio'}
      subtitle={chat ? aQuienSuena(chat.kind, chat.name ?? 'este chat') : undefined}
      changed={form.changed}
      saving={saving}
      error={form.error}
      action={{ testId: 'btn-guardar-recordatorio', label: saving ? 'Guardando…' : label, ready: form.ready, onClick: () => void form.submit() }}
      onClose={onClose}
    >
      <FormCard>
        <FormText testId="titulo-recordatorio" big autoFocus placeholder="¿Qué te recordamos?" value={draft.title} onChange={(event) => change({ title: event.target.value })} />
        <NoteFieldWeb testId="nota-recordatorio" placeholder={chat ? 'Descripción (opcional)' : 'Nota (opcional)'} value={draft.note} onChange={(note) => change({ note })} jwt={jwt} />
        <PictureRow name={form.picture} onPick={form.pickPicture} onRemove={form.takePictureOff} />
      </FormCard>
      <FormCard>
        <WhenRowWeb title="Cuándo" rowTestId="fila-cuando" inputTestId="fecha-recordatorio" value={draft.startsAt} pastAllowed={draft.recurrence !== 'once'} onChange={(startsAt) => change({ startsAt })} />
        <RepeatPickerWeb recurrence={draft.recurrence} rule={draft.repeat} startsAt={draft.startsAt} onChange={(recurrence, repeat) => change({ recurrence, repeat })} />
        {showsDeleteAfter(draft) ? <FormSwitch testId="recordatorio-eliminar-despues" Icon={Trash2} {...DELETE_AFTER_TEXT} value={draft.deleteAfter} onChange={(deleteAfter) => change({ deleteAfter })} /> : null}
      </FormCard>
      <FormLabel>Avisar antes</FormLabel>
      <FormCard>
        <div className="p-4">
          <AdvanceFieldWeb value={draft.advance} onChange={(advance) => change({ advance })} />
        </div>
      </FormCard>
      <FormCard>
        <PlaceRowWeb rowTestId="fila-ubicacion" inputTestId="ubicacion-recordatorio" hint="Dirección o enlace de Google Maps" placeholder="Dirección o enlace de Google Maps" maxLength={MAX_LOCATION_LENGTH} value={draft.location} onChange={(location) => change({ location })} />
      </FormCard>
      {editando ? <TextLink testId="btn-eliminar-recordatorio" tone="danger" disabled={saving} onClick={() => void remove()}>Eliminar recordatorio</TextLink> : null}
      {dialog}
    </AgendaFormPage>
  );
}

/** The picture of its card in the chat: a row that opens the file picker. */
function PictureRow({ name, onPick, onRemove }: { name: string | null; onPick: (file: File | null) => void; onRemove: () => void }) {
  return (
    <div className="flex items-center pr-1.5">
      <label className="flex min-h-[64px] min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pl-4 text-base font-semibold focus-within:bg-primary/[0.03] hover:bg-background/60">
        <RowCircle Icon={ImagePlus} />
        <span className="min-w-0 truncate">{name ?? 'Agregar foto'}</span>
        {/* gates-allow: camara a picture already in the phone or the computer for the reminder's card, as before the redesign: not a shot */}
        <input type="file" accept="image/*" data-testid="imagen-recordatorio" className="sr-only" onChange={(event) => onPick(event.target.files?.[0] ?? null)} />
      </label>
      {name ? <RemoveButton label="Quitar la imagen" onClick={onRemove} /> : null}
    </div>
  );
}
