import { useState } from 'react';
import { toggleChecklistItem, validateChecklistItem, type AgendaChecklist } from '@lilachat/shared';
import { agendaDelete, agendaPatch, agendaPost, type AgendaResult } from '../../agenda/agendaApi';
import type { ChecklistEdit } from '../ChecklistOptionsSheet';
import type { TaskEdit } from '../TaskSheet';
import { useChatCard } from './useChatCard';

type Answer = { checklist: AgendaChecklist };

/** A live checklist and what can be done to it: every change shows at once and goes back, saying why, if the server refuses it. */
export function useChecklistCard(params: { id: string; jwt: string; me: string }) {
  const { id, jwt, me } = params;
  const route = `/checklists/${id}`;
  const { value: checklist, failed, load, put } = useChatCard<AgendaChecklist>({ type: 'checklist', id, route, field: 'checklist', jwt });
  const [error, setError] = useState('');

  const change = async (next: AgendaChecklist, request: Promise<AgendaResult<Answer>>, refused: string) => {
    const before = checklist;
    put(next);
    setError('');
    const response = await request;
    if (response.ok) return put(response.data.checklist);
    if (before) put(before);
    setError(response.message ?? refused);
    if (response.status === 409) void load();
  };

  const toggle = async (itemId: string) => {
    if (!checklist) return;
    const ticked = toggleChecklistItem(checklist.items, itemId, me, new Date());
    if (ticked.ok) await change({ ...checklist, items: ticked.items }, agendaPost<Answer>(`${route}/items/${itemId}/toggle`, jwt, {}), 'No se pudo marcar la tarea.');
  };
  /** Who does it and for when (backlog 30). */
  const saveTask = async (itemId: string, edit: TaskEdit) => {
    if (!checklist) return;
    const items = checklist.items.map((item) => (item.id === itemId ? { ...item, ...edit } : item));
    await change({ ...checklist, items }, agendaPatch<Answer>(`${route}/items/${itemId}`, jwt, edit), 'No se pudo guardar la tarea.');
  };
  /** Its author renames it or changes who ticks and adds (José, 21/10). */
  const saveOptions = async (edit: ChecklistEdit) => {
    if (checklist) await change({ ...checklist, ...edit }, agendaPatch<Answer>(route, jwt, edit), 'No se pudo guardar el checklist.');
  };
  const removeTask = async (itemId: string) => {
    const response = await agendaDelete<Answer>(`${route}/items/${itemId}`, jwt);
    if (response.ok) put(response.data.checklist);
    else setError(response.message ?? 'No se pudo quitar la tarea.');
  };
  const remove = async () => {
    const response = await agendaDelete<{ ok: true }>(route, jwt);
    if (response.ok) put(null);
    else setError(response.message ?? 'No se pudo eliminar el checklist.');
  };
  /** True once it is in: the field closes. */
  const add = async (text: string): Promise<boolean> => {
    const valid = validateChecklistItem(text, checklist?.items ?? []);
    const response = valid.ok ? await agendaPost<Answer>(`${route}/items`, jwt, { text: valid.text }) : { ok: false as const, message: valid.message };
    setError(response.ok ? '' : (response.message ?? 'No se pudo agregar la tarea.'));
    if (response.ok) put(response.data.checklist);
    return response.ok;
  };

  return { checklist, failed, error, load, toggle, saveTask, saveOptions, removeTask, remove, add };
}
