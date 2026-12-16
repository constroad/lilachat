import { useState } from 'react';
import { toggleChecklistItem, validateChecklistItem, type AgendaChecklist } from '@lilachat/shared';
import { api, type ApiResult } from '../../api';
import type { ChecklistEdit } from './ChecklistOptionsDialog';
import type { TaskEdit } from './TaskDialog';
import { useTarjeta } from './useTarjeta';

type Answer = { checklist: AgendaChecklist };

/** A live checklist and what can be done to it: every change shows at once and goes back, saying why, if the server refuses it. */
export function useChecklistCard(params: { id: string; jwt: string; me: string }) {
  const { id, jwt, me } = params;
  const route = `/agenda/checklists/${id}`;
  const { valor: checklist, fallo: failed, cargar: load, reemplazar: put } = useTarjeta<AgendaChecklist>({ tipo: 'checklist', id, ruta: route, campo: 'checklist', jwt });
  const [error, setError] = useState('');

  const change = async (next: AgendaChecklist, request: Promise<ApiResult<Answer>>, refused: string) => {
    const before = checklist;
    put(next);
    setError('');
    const response = await request;
    if (response.ok) return put(response.data.checklist);
    if (before) put(before);
    setError(response.message || refused);
    if (response.status === 409) void load();
  };

  const toggle = async (itemId: string) => {
    if (!checklist) return;
    const ticked = toggleChecklistItem(checklist.items, itemId, me, new Date());
    if (ticked.ok) await change({ ...checklist, items: ticked.items }, api<Answer>(`${route}/items/${itemId}/toggle`, { method: 'POST', jwt }), 'No se pudo marcar la tarea.');
  };
  /** Who does it and for when (backlog 30). */
  const saveTask = async (itemId: string, edit: TaskEdit) => {
    if (!checklist) return;
    const items = checklist.items.map((item) => (item.id === itemId ? { ...item, ...edit } : item));
    await change({ ...checklist, items }, api<Answer>(`${route}/items/${itemId}`, { method: 'PATCH', jwt, body: edit }), 'No se pudo guardar la tarea.');
  };
  /** Its author renames it or changes who ticks and adds (José, 21/10). */
  const saveOptions = async (edit: ChecklistEdit) => {
    if (checklist) await change({ ...checklist, ...edit }, api<Answer>(route, { method: 'PATCH', jwt, body: edit }), 'No se pudo guardar el checklist.');
  };
  const removeTask = async (itemId: string) => {
    const response = await api<Answer>(`${route}/items/${itemId}`, { method: 'DELETE', jwt });
    if (response.ok) put(response.data.checklist);
    else setError(response.message || 'No se pudo quitar la tarea.');
  };
  const remove = async () => {
    const response = await api<{ ok: true }>(route, { method: 'DELETE', jwt });
    if (response.ok) put(null);
    else setError(response.message || 'No se pudo eliminar el checklist.');
  };
  /** True once it is in: the field closes. */
  const add = async (text: string): Promise<boolean> => {
    const valid = validateChecklistItem(text, checklist?.items ?? []);
    const response = valid.ok ? await api<Answer>(`${route}/items`, { jwt, body: { text: valid.text } }) : { ok: false as const, message: valid.message };
    setError(response.ok ? '' : response.message || 'No se pudo agregar la tarea.');
    if (response.ok) put(response.data.checklist);
    return response.ok;
  };

  return { checklist, failed, error, load, toggle, saveTask, saveOptions, removeTask, remove, add };
}
