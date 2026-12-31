import { useEffect, useState } from 'react';
import { CalendarClock, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video, type LucideIcon } from 'lucide-react';
import { callDirection, callLineText, callLinesOf, cuandoDelEvento, filterCalls, formatChatTimestamp, isGroupCall, leerValorDeLlamada, upcomingCalls, type AgendaEvent, type CallDirection, type CallFilter, type CallHistoryEntry } from '@lilachat/shared';
import { api } from '../api';
import { ScheduledCallJoin } from '../chat/scheduledCall/ScheduledCallJoin';
import type { ChatSummary } from '../chat/types';
import { Avatar } from '../ui/Avatar';
import { EmptyLine, ListCard, ListSkeleton, ROW_BUTTON, ROW_LINE, ROW_TIME, ROW_TITLE, RowTile, SectionLabel } from '../ui/ListCard';
import { FieldError, Overlay, PageTitle } from '../ui/Overlay';
import { SegmentedTabs, type Segment } from '../ui/SegmentedTabs';
import { useCalls } from './CallProvider';

const ARROW: Record<CallDirection, { Icon: LucideIcon; tone: string }> = {
  outgoing: { Icon: PhoneOutgoing, tone: 'text-on-surface-variant' },
  incoming: { Icon: PhoneIncoming, tone: 'text-on-surface-variant' },
  unanswered: { Icon: PhoneOutgoing, tone: 'text-on-surface-variant' },
  missed: { Icon: PhoneMissed, tone: 'text-error' },
};

/** The last answer, per session: reopening paints it at once and refreshes behind (another session never sees it). */
let remembered: { jwt: string; calls: CallHistoryEntry[] } | null = null;

const FILTERS: readonly Segment<CallFilter>[] = [
  { key: 'all', label: 'Todas', testId: 'filtro-llamadas-todas' },
  { key: 'missed', label: 'Perdidas', testId: 'filtro-llamadas-perdidas' },
  { key: 'scheduled', label: 'Programadas', testId: 'filtro-llamadas-programadas' },
];

/** The calendar's next events, once per opening: the scheduled calls are among them. */
function useUpcomingEvents(jwt: string): { list: AgendaEvent[] | null; error: string } {
  const [state, setState] = useState<{ list: AgendaEvent[] | null; error: string }>({ list: null, error: '' });
  useEffect(() => {
    let alive = true;
    void api<{ events?: AgendaEvent[] }>('/agenda/events', { jwt }).then((response) => {
      if (alive) setState(response.ok ? { list: response.data.events ?? [], error: '' } : { list: null, error: response.message });
    });
    return () => {
      alive = false;
    };
  }, [jwt]);
  return state;
}

/**
 * «Llamadas» from the web's rail (pending 38, José 21/10, like WhatsApp Web;
 * dressed as the prototype's): each chat's call lines, newest first, all or
 * only the missed ones, and the scheduled calls. A row opens its chat; the
 * button on the right calls back with the same kind (voice or video).
 */
const HISTORY_ERROR = 'No se pudieron cargar las llamadas.';

export function CallsDialog(props: { jwt: string; chatName: (line: CallHistoryEntry) => string; onOpen: (chatId: string) => void; onCall: (line: CallHistoryEntry, name: string, video: boolean) => void; onClose: () => void }) {
  const [calls, setCalls] = useState<CallHistoryEntry[] | null>(() => (remembered?.jwt === props.jwt ? remembered.calls : null));
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<CallFilter>('all');
  useEffect(() => {
    let alive = true;
    void api<unknown>('/calls/history', { jwt: props.jwt }).then((response) => {
      if (!alive) return;
      // A 2xx without its list is a failure, never an empty history that breaks the filter (31/12, the APK's tab).
      const lines = response.ok ? callLinesOf(response.data) : null;
      if (lines) {
        remembered = { jwt: props.jwt, calls: lines };
        setCalls(lines);
      } else setError(response.ok ? HISTORY_ERROR : response.message);
    });
    return () => {
      alive = false;
    };
  }, [props.jwt]);

  const events = useUpcomingEvents(props.jwt);
  const shown = calls ? filterCalls(calls, filter) : null;
  const upcoming = filter === 'missed' ? [] : upcomingCalls(events.list ?? [], Date.now());

  return (
    <Overlay look="page" tab title="Llamadas" header={<PageTitle title="Llamadas" line="Recientes" />} onClose={props.onClose}>
      <SegmentedTabs segments={FILTERS} active={filter} onChange={setFilter} />
      <div className="mt-3 space-y-3">
        {filter === 'scheduled' ? (
          <CallsState loading={events.list === null} error={events.error} empty={upcoming.length === 0} filter={filter} />
        ) : (
          <CallsState loading={shown === null} error={error} empty={shown?.length === 0} filter={filter} />
        )}
        {shown?.length ? <ListCard>{shown.map((line) => <CallRow key={`${line.chatId}-${line.seq}`} line={line} name={props.chatName(line)} onOpen={props.onOpen} onCall={props.onCall} />)}</ListCard> : null}
        {upcoming.length ? (
          <section data-testid="llamadas-programadas">
            {filter === 'all' ? <SectionLabel>Programadas</SectionLabel> : null}
            <ListCard>{upcoming.map((event) => <ScheduledRow key={event.id} event={event} onOpen={props.onOpen} />)}</ListCard>
          </section>
        ) : null}
      </div>
    </Overlay>
  );
}

const EMPTY: Record<CallFilter, string> = { all: 'Todavía no hay llamadas.', missed: 'No tienes llamadas perdidas.', scheduled: 'No hay llamadas programadas.' };

/** What shows instead of the rows: they are on their way, they failed, or there are none. */
function CallsState(props: { loading: boolean; error: string; empty: boolean; filter: CallFilter }) {
  if (props.error) return <FieldError>{props.error}</FieldError>;
  if (props.loading) return <ListSkeleton />;
  return props.empty ? <EmptyLine>{EMPTY[props.filter]}</EmptyLine> : null;
}

/** A scheduled call: when, with whom, and «Unirme» while it is open. */
function ScheduledRow({ event, onOpen }: { event: AgendaEvent; onOpen: (chatId: string) => void }) {
  const chat = event.chat?.name ?? event.chat?.phone;
  return (
    <div className="flex items-center gap-2 pr-4 hover:bg-background">
      <button type="button" data-testid={`llamada-programada-${event.id}`} onClick={() => onOpen(event.chatId)} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
        <RowTile tone="accent" Icon={CalendarClock} />
        <span className="min-w-0 flex-1">
          <span className={`block ${ROW_TITLE}`}>{event.title}</span>
          <span className={`block truncate ${ROW_LINE}`}>{[cuandoDelEvento(event.startsAt, event.endsAt), chat].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
      <ScheduledCallJoin event={event} video={event.call?.video ?? false} compact />
    </div>
  );
}

function CallRow(props: { line: CallHistoryEntry; name: string; onOpen: (chatId: string) => void; onCall: (line: CallHistoryEntry, name: string, video: boolean) => void }) {
  const { line, name } = props;
  const direction = callDirection(line);
  if (!direction) return null;
  const video = leerValorDeLlamada(line.valor)?.video ?? false;
  const { Icon, tone } = ARROW[direction];
  const back = `${video ? 'Videollamada' : 'Llamar'} a ${name}`;
  return (
    <div className="flex items-center gap-1 pr-2 hover:bg-background">
      <button type="button" data-testid={`llamada-${line.chatId}-${line.seq}`} onClick={() => props.onOpen(line.chatId)} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left">
        <Avatar name={name} size={48} />
        <span className="min-w-0 flex-1">
          <span className={`block truncate ${ROW_TITLE} ${direction === 'missed' ? 'text-error' : ''}`}>{name}</span>
          <span className={`flex items-center gap-1 ${ROW_LINE}`}>
            <Icon size={15} className={`shrink-0 ${tone}`} aria-hidden />
            <span className="truncate">{callLineText(line)}</span>
          </span>
        </span>
        <span className={ROW_TIME}>{formatChatTimestamp(line.at)}</span>
      </button>
      <button type="button" data-testid={`llamar-${line.chatId}-${line.seq}`} aria-label={back} title={back} onClick={() => props.onCall(line, name, video)} className={ROW_BUTTON}>
        {video ? <Video size={22} /> : <Phone size={22} />}
      </button>
    </div>
  );
}

/** The dialog as the shell mounts it: names from the chats it has, calls through the session's call provider. */
export function CallsHistory(props: { jwt: string; chats: readonly ChatSummary[]; onOpen: (chatId: string) => void; onClose: () => void }) {
  const { call, callGroup } = useCalls();
  // The list's name first (it knows the phone book); the server's while the list is not here yet.
  const chatName = (line: CallHistoryEntry) => {
    const chat = props.chats.find((one) => one.id === line.chatId);
    return chat?.name ?? line.title ?? chat?.phone ?? line.phone ?? 'Conversación';
  };
  const callBack = (line: CallHistoryEntry, name: string, video: boolean) => (isGroupCall(line, props.chats.find((one) => one.id === line.chatId)?.kind) ? callGroup : call)(line.chatId, name, video);
  return <CallsDialog jwt={props.jwt} chatName={chatName} onOpen={props.onOpen} onCall={callBack} onClose={props.onClose} />;
}
