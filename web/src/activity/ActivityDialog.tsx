import { useEffect, useState } from 'react';
import { MessagesSquare } from 'lucide-react';
import { ACTIVITY_TABS, activityDaySections, formatChatTimestamp, formatPhoneDisplay, textoDelChipDeHilo, type ActivityItem, type ActivityType } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { EmptyLine, ListCard, ListSkeleton, ROW_LINE, ROW_TIME, ROW_TITLE, SectionLabel } from '../ui/ListCard';
import { FieldError, Overlay } from '../ui/Overlay';
import { SegmentedTabs } from '../ui/SegmentedTabs';
import { TextoDelMensaje } from '../chat/TextoDelMensaje';
import { activityCache, fetchActivity, useCached, syncActivityChips } from '../spaces/spaceCache';

const EMPTY: Record<ActivityType, string> = { mentions: 'Nadie te mencionó todavía.', threads: 'Todavía no estás en ningún hilo.', reactions: 'Todavía nadie reaccionó a tus mensajes.' };
const NO_NAMES: ReadonlyMap<string, string> = new Map();
const nameOf = (person: { name?: string; phone?: string }) => person.name?.trim() || (person.phone ? formatPhoneDisplay(person.phone) : 'Alguien');
const chatLabel = (item: ActivityItem) => (item.chat.channel ? `#${item.chat.name ?? ''}` : (item.chat.name ?? (item.chat.phone ? formatPhoneDisplay(item.chat.phone) : 'Conversación')));
const keyOf = (item: ActivityItem) => `${item.chatId}-${item.seq}`;

/** A thread opens on its last reply: a reply is not in the chat, so jumping to it opens the panel. */
const openTarget = (item: ActivityItem, tab: ActivityType): ActivityItem => (tab === 'threads' && item.thread?.lastSeq ? { ...item, seq: item.thread.lastSeq } : item);

/**
 * «Menciones y actividad» of a space (design `e-19-menciones-actividad`):
 * Menciones · Hilos · Reacciones with what is new, by day, dressed as the
 * prototype's «Hilos» and «Menciones» screens.
 */
export function ActivityDialog(props: { spaceId: string; spaceName: string; jwt: string; myUserId: string; initialTab: ActivityType; onOpen: (item: ActivityItem) => void; onClose: () => void }) {
  const [tab, setTab] = useState<ActivityType>(props.initialTab);
  // Each tab keeps what it showed: Menciones → Hilos → Menciones no longer goes grey three times (22/10).
  const page = useCached(activityCache, `${props.spaceId}:activity:${tab}`, fetchActivity(props.jwt, props.spaceId, tab));
  const items: ActivityItem[] | null = page.value?.items ?? null;
  const unread = page.value?.unread ?? { mentions: 0, threads: 0 };
  const error = items ? '' : (page.error ?? '');
  const counts: Partial<Record<ActivityType, number>> = { mentions: unread.mentions, threads: unread.threads };
  const fresh = page.value?.unread;
  useEffect(() => {
    if (fresh) syncActivityChips(props.spaceId, fresh);
  }, [fresh, props.spaceId]);

  return (
    <Overlay look="page" title={`Menciones y actividad · ${props.spaceName}`} heading={ACTIVITY_TABS.find((option) => option.type === tab)?.label} onClose={props.onClose} wide>
      <SegmentedTabs segments={ACTIVITY_TABS.map((option) => ({ key: option.type, label: option.label, count: counts[option.type], testId: `actividad-${option.type}` }))} active={tab} onChange={setTab} />
      <div className="mt-3 space-y-3">
        <FieldError>{error}</FieldError>
        {items === null && !error ? <ListSkeleton rows={2} /> : null}
        {items !== null && items.length === 0 ? <EmptyLine>{EMPTY[tab]}</EmptyLine> : null}
        {activityDaySections(items ?? [], new Date()).map((section) => {
          const fresh = section.items.filter((item) => item.unread).length;
          return (
            <section key={section.title}>
              <SectionLabel aside={fresh > 0 ? <span className="text-primary">{`${fresh} ${fresh === 1 ? 'nueva' : 'nuevas'}`}</span> : null}>{section.title}</SectionLabel>
              <ListCard>{section.items.map((item) => <ActivityRow key={keyOf(item)} item={item} tab={tab} myUserId={props.myUserId} onOpen={() => props.onOpen(openTarget(item, tab))} />)}</ListCard>
            </section>
          );
        })}
      </div>
    </Overlay>
  );
}

/** Who, where and when, and the message with its mentions (prototype `menciones` and `hilos`): the whole row opens it in its chat. */
function ActivityRow(props: { item: ActivityItem; tab: ActivityType; myUserId: string; onOpen: () => void }) {
  const { item, tab } = props;
  const thread = tab === 'threads';
  const time = <span className={ROW_TIME}>{formatChatTimestamp(item.at)}</span>;
  const unread = item.unread ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-badge" aria-label="Nueva" /> : null;
  return (
    <article data-testid={`actividad-item-${keyOf(item)}`} className="relative flex items-start gap-3 px-4 py-3 hover:bg-background">
      {thread ? <span className="flex w-9 shrink-0 pt-0.5"><Avatar name={nameOf(item.author)} size={28} /></span> : <span className="pt-0.5"><Avatar name={nameOf(item.author)} size={48} /></span>}
      <div className="min-w-0 flex-1">
        {thread ? <p className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs font-bold text-on-surface-variant">{chatLabel(item)}</span>{unread}</p> : null}
        <p className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate">
            <button type="button" data-testid={`responder-${keyOf(item)}`} onClick={props.onOpen} className={`${ROW_TITLE} after:absolute after:inset-0 after:content-['']`}>{nameOf(item.author)}</button>
            {thread ? null : <span className="text-[13px] font-semibold text-on-surface-variant"> en {chatLabel(item)}</span>}
          </span>
          {thread ? null : <>{time}{unread}</>}
        </p>
        {item.body ? <div className={ROW_LINE}><TextoDelMensaje clave={`actividad-${keyOf(item)}`} texto={item.body} menciones={item.menciones} nombres={NO_NAMES} yo={props.myUserId} mio={false} /></div> : null}
        {item.reactions?.length ? <p className="mt-1.5 flex flex-wrap gap-1.5">{item.reactions.map((reaction) => <span key={reaction.emoji} className="rounded-full bg-background px-2.5 py-0.5 text-sm">{`${reaction.emoji} ${reaction.count}`}</span>)}</p> : null}
        {thread ? (
          <p className="mt-1 flex items-center gap-1 text-[13px] font-bold text-primary">
            <MessagesSquare size={15} className="shrink-0" aria-hidden />
            {`${textoDelChipDeHilo({ respuestas: item.thread?.replies ?? 0 })} · ${formatChatTimestamp(item.thread?.lastAt ?? item.at)}`}
          </p>
        ) : null}
      </div>
    </article>
  );
}
