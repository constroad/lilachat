import { useCallback, useEffect, useState } from 'react';
import type { AgendaChecklist } from '@lilachat/shared';
import { api } from '../api';

/** What was assigned to me in my chats' checklists (backlog 30); `count` goes on the segment. */
export function useMyTasks(jwt: string) {
  const [checklists, setChecklists] = useState<AgendaChecklist[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    const response = await api<{ checklists: AgendaChecklist[] }>('/agenda/checklists/mine', { jwt });
    if (response.ok) setChecklists(response.data.checklists);
    setFailed(!response.ok);
  }, [jwt]);
  useEffect(() => {
    void load();
  }, [load]);
  const count = checklists?.reduce((total, checklist) => total + checklist.items.length, 0) ?? 0;
  return { checklists, failed, load, count };
}
