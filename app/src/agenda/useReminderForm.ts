import { useState } from 'react';
import { Alert } from '../ui/ask/alert';
import { crearRecordatorio, editarRecordatorio, reminderBody, reminderChanged, reminderDraftOf, type ReminderFormDraft } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import type { FotoElegida } from '../chat/fotoDeGrupo';
import { agendaDelete, agendaPatch, agendaPost, publicarRecordatorio, quitarImagenDeRecordatorio, subirImagenDeRecordatorio, type AgendaReminder } from './agendaApi';

export type ReminderFormParams = {
  credential: Credential;
  /** With a reminder the form edits it. */
  editando?: AgendaReminder;
  /** Of a chat (José, 19/10): it lives there, everyone hears it, and it carries a picture. In a group, its admins make it (the server says so). */
  grupo?: { id: string; name: string; kind?: 'direct' | 'group' | 'notas' };
  onClose: () => void;
  /** Something was made, changed or deleted: the list is asked for again. */
  onCreated: () => void;
};

/** What the form of a reminder holds and does. */
export function useReminderForm(params: ReminderFormParams) {
  const { editando, grupo } = params;
  const { jwt } = params.credential;
  // The screen is mounted on opening, so what it starts with is of THIS opening.
  const [draft, setDraft] = useState<ReminderFormDraft>(() => reminderDraftOf(editando, new Date()));
  const [photo, setPhoto] = useState<FotoElegida | null>(null);
  /** When editing: take off the picture it had. */
  const [photoOff, setPhotoOff] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<ReminderFormDraft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setError('');
  };
  const finish = () => {
    params.onCreated();
    params.onClose();
  };

  /** New: with a picture in a chat, its card goes out at the end (`guardarRecordatorio.ts`). */
  const create = () =>
    crearRecordatorio(
      { conImagen: Boolean(photo), delGrupo: Boolean(grupo) },
      {
        crear: async ({ publicar }) => {
          const body = reminderBody(draft);
          const response = await agendaPost<{ id?: string }>('/reminders', jwt, { ...body, note: body.note || undefined, chatId: grupo?.id, publicar });
          return response.ok && response.data.id ? { ok: true, id: response.data.id } : { ok: false, motivo: (!response.ok && response.message) || 'No se pudo guardar.' };
        },
        subirImagen: (id) => subirImagenDeRecordatorio(id, jwt, photo!),
        publicar: (id) => publicarRecordatorio(id, jwt),
      }
    );

  /** Edited: the fields and the picture —new, taken off or the same—. */
  const save = (id: string) =>
    editarRecordatorio(
      { imagen: photo ? 'nueva' : photoOff && editando?.imageUrl ? 'quitar' : 'igual' },
      {
        guardar: async () => {
          const response = await agendaPatch<{ id?: string }>(`/reminders/${id}`, jwt, reminderBody(draft));
          return response.ok ? { ok: true } : { ok: false, motivo: response.message ?? 'No se pudo guardar.' };
        },
        subirImagen: () => subirImagenDeRecordatorio(id, jwt, photo!),
        quitarImagen: () => quitarImagenDeRecordatorio(id, jwt),
      }
    );

  const submit = async () => {
    if (saving) return;
    if (!draft.title.trim()) return setError('Escribe de qué es.');
    if (draft.startsAt.getTime() < Date.now() && draft.recurrence === 'once') return setError('Esa hora ya pasó. Elige una que venga.');
    setSaving(true);
    const result = editando ? await save(editando._id) : await create();
    setSaving(false);
    if (!result.ok) return setError(result.motivo);
    finish();
  };

  const remove = () => {
    if (!editando) return;
    const send = async () => {
      const result = await agendaDelete(`/reminders/${editando._id}`, jwt);
      if (!result.ok) return setError(result.message ?? 'No se pudo eliminar.');
      finish();
    };
    Alert.alert('Eliminar recordatorio', `«${editando.title}» deja de sonar y desaparece de la lista.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => void send() },
    ]);
  };

  return { draft, change, photo, setPhoto, photoOff, takePhotoOff: () => setPhotoOff(true), error, saving, submit, remove, changed: reminderChanged(draft, editando), ready: Boolean(draft.title.trim()) };
}
