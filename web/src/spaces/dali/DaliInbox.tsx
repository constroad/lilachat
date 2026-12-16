import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, FolderOpen, Kanban, Rows3, Search, X } from 'lucide-react';
import { inboxFiguresOf, inboxOf, inboxUnreadByView, searchProspects, type InboxFigure, type InboxView, type ProspectView } from '@lilachat/shared';
import type { ChatAction } from '../../chat/menuDelChat';
import type { ChatSummary } from '../../chat/types';
import { EmptyNote, Segmented, SkeletonRows, TextButton } from './daliParts';
import { ProspectRow } from './ProspectRow';
import type { ProspectList } from './prospectsApi';

type Props = {
  list: ProspectList | null;
  failed: boolean;
  onRetry: () => void;
  /** The space's chats: only used here for each prospect's unread count (the Chats tab shows the rest). */
  chats: ChatSummary[] | null;
  yo: string;
  selectedChatId: string | null;
  service?: string;
  onService: (key: string | undefined) => void;
  now: Date;
  phone?: boolean;
  onOpenProspect: (prospect: ProspectView) => void;
  onOpenChat: (chat: ChatSummary) => void;
  onChatAction: (chat: ChatSummary, action: ChatAction) => void;
  onFollowUps: () => void;
  /** «No es cliente»: the row leaves the inbox (José 16/12). */
  onNotClient: (prospect: ProspectView) => void;
  /** Lista or Tablero (IA link 346): on a phone the board takes the list's place under the header. */
  layout: InboxLayout;
  onLayout: (layout: InboxLayout) => void;
  /** The board for the prospects the search leaves (a phone only: a computer shows it beside the list). */
  board?: (prospects: readonly ProspectView[]) => ReactNode;
};

export type InboxLayout = 'list' | 'board';

/** One UI (prototype out_o9/v5, José 15/12): a section is a sentence-case label over a rounded card. */
const CARD = 'overflow-hidden rounded-[26px] bg-surface';
const SECTION_LABEL = 'px-2.5 pb-2 pt-1 text-[13px] font-bold text-on-surface-variant';

/**
 * The inbox of a Dali space, One UI (prototype out_o9/v5, `daliInbox()`): the search, the three figures (late, due
 * today, new; the follow-up ones open today's follow-ups), the three views, the service filter (José 16/11), the
 * three sections each in one card, and the plain questions folded.
 */
export function DaliInbox(props: Props) {
  const { list, now } = props;
  const [chosen, setChosen] = useState<InboxView | null>(null);
  const [query, setQuery] = useState('');
  const all = useMemo(() => list?.prospects ?? [], [list]);
  const prospects = useMemo(() => searchProspects(all, query), [all, query]);
  const me = list?.me ?? props.yo;
  const unreadOf = useMemo(() => new Map((props.chats ?? []).map((chat) => [chat.id, chat.unread])), [props.chats]);
  const view: InboxView = chosen ?? (inboxOf(prospects, { me, view: 'mine', service: props.service }, now).counts.mine > 0 ? 'mine' : 'all');
  // Unread first, then late, then the most recent (José 26/11).
  const inbox = useMemo(() => inboxOf(prospects, { me, view, service: props.service, unreadOf: (chatId) => unreadOf.get(chatId) ?? 0 }, now), [prospects, me, view, props.service, now, unreadOf]);
  const figures = useMemo(() => inboxFiguresOf(all, me, now), [all, me, now]);
  const unreadByView = useMemo(() => inboxUnreadByView(prospects, (chatId) => unreadOf.get(chatId) ?? 0, { me, service: props.service }), [prospects, unreadOf, me, props.service]);
  const row = (prospect: ProspectView) => <ProspectRow key={prospect.id} prospect={prospect} unread={unreadOf.get(prospect.chatId)} selected={prospect.chatId === props.selectedChatId} now={now} onOpen={() => props.onOpenProspect(prospect)} onNotClient={props.onNotClient} />;

  const showBoard = props.layout === 'board' && props.board !== undefined;
  return (
    <div data-testid="bandeja-dali" className="space-y-3 px-3 py-3">
      <SearchBox value={query} onChange={setQuery} />
      {list ? <Figures figures={figures} onFollowUps={props.onFollowUps} /> : null}
      <Segmented
        testId="vista-dali"
        value={props.layout}
        onChange={props.onLayout}
        segments={[
          { key: 'list', label: 'Lista', icon: <Rows3 size={16} /> },
          { key: 'board', label: 'Tablero', icon: <Kanban size={16} /> },
        ]}
      />
      {showBoard ? null : (
        <Segmented
          testId="vista-bandeja"
          value={view}
          onChange={setChosen}
          segments={[
            { key: 'mine', label: 'Míos', count: inbox.counts.mine, unread: unreadByView.mine },
            { key: 'unassigned', label: 'Sin asignar', count: inbox.counts.unassigned, unread: unreadByView.unassigned },
            { key: 'all', label: 'Todos', count: inbox.counts.all, unread: unreadByView.all },
          ]}
        />
      )}
      <ServiceFilter services={inbox.services} value={props.service} onChange={props.onService} />
      {showBoard ? <div className="-mx-3">{props.board?.(prospects)}</div> : <InboxBody {...props} searching={query.trim() !== ''} inbox={inbox} row={row} />}
    </div>
  );
}

/** «Buscar prospecto» (prototype `.card` 46 px, radius 23): name, phone, service or what Dali understood. */
function SearchBox(props: { value: string; onChange: (next: string) => void }) {
  return (
    <div className={`flex h-[46px] items-center gap-2.5 rounded-full px-4 ${CARD}`}>
      <Search size={20} className="shrink-0 text-on-surface-variant" />
      <input
        data-testid="buscar-prospecto"
        type="search"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
        placeholder="Buscar prospecto"
        aria-label="Buscar prospecto"
        className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden"
      />
      {props.value ? (
        <button type="button" data-testid="limpiar-busqueda-prospecto" aria-label="Limpiar la búsqueda" onClick={() => props.onChange('')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-on-surface/5">
          <X size={16} />
        </button>
      ) : null}
    </div>
  );
}

/**
 * The three figures (prototype v6, IA link 346): a tile each with its label, the number and a chip that says what it
 * counts; a figure with follow-ups behind it opens «Seguimientos de hoy».
 */
function Figures(props: { figures: readonly InboxFigure[]; onFollowUps: () => void }) {
  return (
    <div data-testid="seguimientos-de-hoy" className="grid grid-cols-3 gap-2">
      {props.figures.map((figure) => {
        const late = figure.key === 'late' && figure.value > 0;
        const content = (
          <>
            <span className="block text-[12px] font-bold text-on-surface-variant">{figure.label}</span>
            <b className={`block text-[26px] font-extrabold leading-tight tracking-tight tabular-nums ${late ? 'text-error' : 'text-on-surface'}`}>{figure.value}</b>
            <span data-testid={`chip-${figure.key}`} className={`mt-1 inline-block rounded-[10px] px-2 py-0.5 text-[11px] font-bold leading-tight ${late ? 'bg-error/10 text-error' : 'bg-primary/10 text-primary'}`}>{figure.hint}</span>
          </>
        );
        const tile = `flex flex-col items-start rounded-[22px] p-3 text-left ${CARD}`;
        return figure.opensFollowUps ? (
          <button key={figure.key} type="button" data-testid={`cifra-${figure.key}`} aria-label={`${figure.spoken}: ${figure.hint}`} onClick={props.onFollowUps} className={`${tile} hover:ring-1 hover:ring-outline/30`}>
            {content}
          </button>
        ) : (
          <div key={figure.key} data-testid={`cifra-${figure.key}`} aria-label={`${figure.spoken}: ${figure.hint}`} role="group" className={tile}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

function InboxBody(props: Props & { searching: boolean; inbox: ReturnType<typeof inboxOf>; row: (prospect: ProspectView) => ReactNode }) {
  const { list, inbox } = props;
  if (!list && props.failed) return <EmptyNote title="No se pudo cargar la bandeja." action={<TextButton testId="reintentar-bandeja" onClick={props.onRetry}>Reintentar</TextButton>} />;
  if (!list) return <SkeletonRows />;
  if (inbox.sections.length === 0 && inbox.consults.length === 0) {
    if (props.searching) return <EmptyNote title="Nadie con ese nombre, número o servicio.">Prueba con «Todos» o con menos palabras.</EmptyNote>;
    return <EmptyNote title={list.prospects.length ? 'Nada en esta vista.' : 'Todavía no hay prospectos.'}>{list.prospects.length ? 'Prueba con «Todos» o con otro servicio.' : 'Cuando alguien escriba por WhatsApp, Dali le contesta primero y aparece aquí.'}</EmptyNote>;
  }
  return (
    <>
      {inbox.sections.map((section) => (
        <section key={section.key} data-testid={`seccion-${section.key}`}>
          <p className={SECTION_LABEL}>{`${section.label} · ${section.items.length}`}</p>
          <div className={`divide-y divide-outline/10 ${CARD}`}>{section.items.map(props.row)}</div>
        </section>
      ))}
      <Folded testId="solo-consultas" title={`Solo consultas · ${inbox.consults.length}`} hint="Dali las atiende solo y no ocupan al equipo" hidden={inbox.consults.length === 0}>
        {inbox.consults.map(props.row)}
      </Folded>
    </>
  );
}

function ServiceFilter(props: { services: { key: string; name: string; count: number }[]; value?: string; onChange: (key: string | undefined) => void }) {
  if (props.services.length < 2 && !props.value) return null;
  return (
    <label className="flex items-center gap-2 px-1 text-[13px] text-on-surface-variant">
      <span className="shrink-0">Servicio</span>
      <select data-testid="filtro-servicio" value={props.value ?? ''} onChange={(event) => props.onChange(event.target.value || undefined)} className={`h-9 min-w-0 flex-1 rounded-full px-3 text-[13px] text-on-surface ${CARD}`}>
        <option value="">Todos los servicios</option>
        {props.services.map((service) => (
          <option key={service.key} value={service.key}>{`${service.name} · ${service.count}`}</option>
        ))}
      </select>
    </label>
  );
}

/** «Solo consultas»: a card that opens; its rows continue it. */
function Folded(props: { testId: string; title: string; hint?: string; hidden?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  if (props.hidden) return null;
  return (
    <section className={CARD}>
      <button type="button" data-testid={props.testId} aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><FolderOpen size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{props.title}</span>
          {props.hint ? <span className="block text-[13px] text-on-surface-variant">{props.hint}</span> : null}
        </span>
        <ChevronDown size={18} className={`shrink-0 text-on-surface-variant transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? <div className="divide-y divide-outline/10 border-t border-outline/10">{props.children}</div> : null}
    </section>
  );
}
