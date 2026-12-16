import { useEffect, useState } from 'react';
import { ChevronRight, ListChecks } from 'lucide-react';
import { checklistSummaryLine, checklistsBadge, type ChecklistSummary } from '@lilachat/shared';
import { api } from '../../api';
import { LIST_ROW, ListCard, RowTile, SectionLabel } from '../../ui/ListCard';

/** How many the card shows before «Ver los N checklists». */
const VISIBLE = 3;

/**
 * «Checklists» in the chat info on the web, like the app's (backlog 30;
 * design `k-05-checklists-del-chat`): progress and what is late; a click goes
 * to its card in the chat.
 */
export function ChecklistsCard(props: { chatId: string; jwt: string; onOpen: (seq: number) => void }) {
  const [checklists, setChecklists] = useState<ChecklistSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let current = true;
    void api<{ checklists: ChecklistSummary[] }>(`/agenda/checklists?chatId=${props.chatId}`, { method: 'GET', jwt: props.jwt }).then((response) => {
      if (!current) return;
      if (response.ok) setChecklists(response.data.checklists);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [props.chatId, props.jwt]);

  if (failed) return <p className="px-2.5 text-[13px] text-on-surface-variant">No se pudieron cargar los checklists.</p>;
  if (!checklists?.length) return null;
  const shown = all ? checklists : checklists.slice(0, VISIBLE);
  return (
    <section data-testid="tarjeta-checklists">
      <SectionLabel aside={<span data-testid="checklists-activos">{checklistsBadge(checklists)}</span>}>Checklists del chat</SectionLabel>
      <ListCard>
        {shown.map((checklist) => {
          const line = checklistSummaryLine(checklist);
          const { cardSeq } = checklist;
          return (
            <button key={checklist._id} type="button" data-testid={`checklist-del-chat-${checklist._id}`} disabled={!cardSeq} onClick={() => cardSeq && props.onOpen(cardSeq)} className={`${LIST_ROW} hover:bg-background disabled:cursor-default`}>
              <RowTile tone="checklist" Icon={ListChecks} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-base font-bold leading-6">{checklist.title}</span>
                  {line.complete ? <span className="shrink-0 rounded-full bg-en-linea/10 px-2 py-0.5 text-[11px] font-extrabold text-en-linea">Completo</span> : null}
                </span>
                <span className="my-1 block h-1 overflow-hidden rounded-full bg-surface-variant"><span className="block h-full rounded-full bg-avatar-2" style={{ width: `${checklist.total ? (checklist.done / checklist.total) * 100 : 0}%` }} /></span>
                <span className="block text-sm text-on-surface-variant">
                  {line.progress}
                  {line.late ? <span className="font-semibold text-error">{` · ${line.late}`}</span> : null}
                </span>
              </span>
              {cardSeq ? <ChevronRight size={20} className="shrink-0" /> : null}
            </button>
          );
        })}
        {checklists.length > VISIBLE ? (
          <button type="button" data-testid="btn-ver-todos-checklists" onClick={() => setAll((before) => !before)} className="min-h-[48px] w-full text-sm font-bold text-primary hover:bg-background">
            {all ? 'Ver menos' : `Ver los ${checklists.length} checklists`}
          </button>
        ) : null}
      </ListCard>
    </section>
  );
}
