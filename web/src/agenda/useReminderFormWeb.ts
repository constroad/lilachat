import { useState } from 'react';
import { crearRecordatorio, editarRecordatorio, reminderBody, reminderChanged, reminderDraftOf, type AgendaReminder, type ReminderFormDraft } from '@lilachat/shared';
import { api } from '../api';
import { shrinkPhotoBlob } from '../chat/shrinkPhoto';
import { validarRecordatorio } from './formularioDeRecordatorio';

type Params = { jwt: string; chatId?: string; editing?: AgendaReminder; onSaved: () => void };

/** The picture goes as a file: the common `api` sends JSON. */
async function uploadPicture(id: string, file: File, jwt: string): Promise<{ ok: true } | { ok: false; motivo: string }> {
  // Portal's standard (28/10): the reminder's picture goes lighter too.
  const picture = await shrinkPhotoBlob(file, file.name);
  const form = new FormData();
  form.append('file', picture.blob, picture.name);
  try {
    const response = await fetch(`/api/agenda/reminders/${id}/imagen`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}` }, body: form });
    if (response.ok) return { ok: true };
    const answer = (await response.json().catch(() => ({}))) as { message?: string };
    return { ok: false, motivo: answer.message ?? 'No se pudo subir.' };
  } catch {
    return { ok: false, motivo: 'No se pudo conectar. Revisa tu conexión.' };
  }
}

/**
 * What the form of a reminder holds and does on the web (W3c, 20/10), with the app's body and its
 * order (`crearRecordatorio`: with a picture it is published only after it went up).
 */
export function useReminderFormWeb({ jwt, chatId, editing, onSaved }: Params) {
  const [draft, setDraft] = useState<ReminderFormDraft>(() => reminderDraftOf(editing, new Date()));
  const [picture, setPicture] = useState<File | null>(null);
  const [pictureOff, setPictureOff] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const change = (part: Partial<ReminderFormDraft>) => {
    setDraft((before) => ({ ...before, ...part }));
    setError('');
  };

  const create = () =>
    crearRecordatorio(
      { conImagen: Boolean(picture), delGrupo: Boolean(chatId) },
      {
        crear: async ({ publicar }) => {
          const body = reminderBody(draft);
          const response = await api<{ id?: string }>('/agenda/reminders', { jwt, body: { ...body, note: body.note || undefined, ...(chatId ? { chatId, publicar } : {}) } });
          return response.ok && response.data.id ? { ok: true, id: response.data.id } : { ok: false, motivo: response.ok ? 'No se pudo crear.' : response.message };
        },
        subirImagen: (id) => uploadPicture(id, picture!, jwt),
        publicar: async (id) => ({ ok: (await api(`/agenda/reminders/${id}/publicar`, { method: 'POST', jwt, body: {} })).ok }),
      }
    );

  const save = (id: string) =>
    editarRecordatorio(
      { imagen: picture ? 'nueva' : pictureOff ? 'quitar' : 'igual' },
      {
        guardar: async () => {
          const response = await api(`/agenda/reminders/${id}`, { method: 'PATCH', jwt, body: reminderBody(draft) });
          return response.ok ? { ok: true } : { ok: false, motivo: response.message };
        },
        subirImagen: () => uploadPicture(id, picture!, jwt),
        quitarImagen: async () => ({ ok: (await api(`/agenda/reminders/${id}/imagen`, { method: 'DELETE', jwt })).ok }),
      }
    );

  const submit = async () => {
    if (saving) return;
    const problem = validarRecordatorio({ titulo: draft.title, cuando: draft.startsAt, repetir: draft.recurrence, ahora: new Date() });
    if (problem) return setError(problem);
    setSaving(true);
    setError('');
    const result = editing ? await save(editing._id) : await create();
    setSaving(false);
    // Saved even if the picture fails: it closes (trying again would make another one like it).
    if (result.ok || result.guardado) return onSaved();
    setError(result.motivo);
  };

  const remove = async () => {
    if (!editing || saving) return;
    setSaving(true);
    const response = await api(`/agenda/reminders/${editing._id}`, { method: 'DELETE', jwt });
    setSaving(false);
    if (response.ok) onSaved();
    else setError(response.message);
  };

  return {
    draft,
    change,
    picture: picture?.name ?? (editing?.imageUrl && !pictureOff ? 'Cambiar la foto' : null),
    pickPicture: (file: File | null) => {
      setPicture(file);
      setPictureOff(false);
    },
    takePictureOff: () => {
      setPicture(null);
      setPictureOff(true);
    },
    error,
    saving,
    submit,
    remove,
    ready: Boolean(draft.title.trim()),
    changed: reminderChanged(draft, editing) || picture !== null,
  };
}
