import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronLeft, ExternalLink, Link2, MoreVertical } from 'lucide-react';
import { CLIENT_SERVICE_STATUS_LABELS, serviceHeadLine, serviceSlimLine, SHELL_MIN_HEIGHT_PX, SHELL_WIDE_MIN_PX, type ServiceTabItem, type ServiceTabKey, type SpaceClientService } from '@lilachat/shared';
import { useDismiss } from '../../ui/useDismiss';
import { FilterChip, StatePill } from './ClientTabPartsWeb';
import { STATUS_TONE } from './tones';

const COMPACT_QUERY = `(max-width: ${SHELL_WIDE_MIN_PX - 1}px), (max-height: ${SHELL_MIN_HEIGHT_PX - 1}px)`;
const matchesCompact = () => typeof window.matchMedia === 'function' && window.matchMedia(COMPACT_QUERY).matches;

/** A phone: the open service takes the screen and «Pendientes» lives in «Checklist» (José 19/11). */
export function useCompactShell(): boolean {
  const [compact, setCompact] = useState(matchesCompact);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(COMPACT_QUERY);
    const onChange = () => setCompact(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return compact;
}

/** Where a section puts its actions: at the right of the service's tab bar (design cc-03…cc-05). */
/** `undefined`: no shell around (inline); `null`: the shell's bar is not mounted yet. */
const ActionsSlot = createContext<HTMLElement | null | undefined>(undefined);

/** A section's buttons («Crear informe», «Subir», «Capas»…): in the tab bar when there is one, inline otherwise. */
export function SectionActions(props: { children: ReactNode }) {
  const slot = useContext(ActionsSlot);
  if (slot) return createPortal(props.children, slot);
  if (slot === null) return null;
  return <div className="flex flex-wrap items-center justify-end gap-2">{props.children}</div>;
}

export const SHELL_ACTION = 'flex h-10 shrink-0 items-center gap-2 rounded-xl border border-outline/20 bg-surface px-3 text-[13px] font-semibold text-on-surface hover:bg-background';
/** 36 px (cc-03 pixel diff 20/11): «Crear informe», the one caller. */
export const SHELL_PRIMARY = 'flex h-9 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-[13px] font-bold text-on-primary hover:bg-primary/90 disabled:opacity-60';

/** The service's state (One UI `.st`, José 15/12): a pill (not on a phone: José 20/11). */
const StatusChip = ({ service }: { service: SpaceClientService }) => <StatePill testId="servicio-estado" label={CLIENT_SERVICE_STATUS_LABELS[service.status]} className={STATUS_TONE[service.status]} />;

/** «⋯» of the head: what the service has outside Lilachat. Without it, no menu. */
function MoreMenu(props: { portalUrl?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(open, box, () => setOpen(false));
  if (!props.portalUrl) return null;
  return (
    <div ref={box} className="relative">
      <button type="button" data-testid="servicio-mas" aria-label="Más opciones" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="grid h-10 w-10 place-items-center rounded-xl border border-outline/20 bg-surface text-on-surface hover:bg-background"><MoreVertical size={18} /></button>
      {open ? (
        <div role="menu" className="absolute right-0 top-12 z-30 w-56 rounded-xl border border-outline/15 bg-surface p-1.5 shadow-lg">
          <a role="menuitem" href={props.portalUrl} target="_blank" rel="noreferrer" data-testid="abrir-servicio-portal" onClick={() => setOpen(false)} className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-on-surface hover:bg-background"><ExternalLink size={15} /> Abrir en el Portal</a>
        </div>
      ) : null}
    </div>
  );
}

type TabBarProps = { tabs: ServiceTabItem[]; tab: ServiceTabKey; onTab: (tab: ServiceTabKey) => void; onSlot: (slot: HTMLElement | null) => void; compact: boolean; /** The map's one-row head (José 20/11): lower tabs. */ dense?: boolean };

function TabBar(props: TabBarProps) {
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-x-3 ${props.compact ? 'px-3 pb-2' : ''} ${props.dense ? '' : 'pt-1'}`}>
      {/* One UI (prototype `.filters .fc`, José 15/12): the sections as chips, the open one in ink. */}
      <div role="tablist" className="flex max-w-full shrink-0 gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {props.tabs.map((one) => <FilterChip key={one.key} role="tab" testId={`pestana-detalle-${one.key}`} label={one.label} count={one.count} on={one.key === props.tab} onClick={() => props.onTab(one.key)} />)}
      </div>
      <div ref={props.onSlot} data-testid="acciones-seccion" className="ml-auto flex min-w-0 items-center justify-end gap-2 py-1.5" />
    </div>
  );
}

type HeadProps = { service: SpaceClientService; clientName?: string; onBack: () => void; onShare?: () => void; portalUrl?: string };

const LinkButton = (props: { onShare?: () => void; small?: boolean }) => (props.onShare
  ? <button type="button" data-testid="enlace-servicio" aria-label="Enlace del servicio" title="Enlace del servicio" onClick={props.onShare} className={`grid ${props.small ? 'h-10 w-10' : 'h-11 w-11'} shrink-0 place-items-center rounded-xl border border-outline/20 text-on-surface hover:bg-background`}><Link2 size={17} /></button>
  : null);

/**
 * The service's head on a phone, in every tab (José 20/11, designs mapa-v2 and ped-v2): ONE row, the name with the client and
 * the progress under it, link and «⋯»; the map takes the rest. No state chip, no bar: the
 * panel's «Avance de la obra» has them.
 */
function SlimCompactHead(props: HeadProps) {
  const line = serviceSlimLine(props.service, props.clientName);
  return (
    <div data-testid="cabecera-servicio-mapa" className="flex items-center gap-2 px-3 py-1.5">
      <button type="button" data-testid="volver-a-servicios" aria-label="Volver a Servicios" onClick={props.onBack} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface hover:bg-on-surface/5"><ArrowLeft size={20} /></button>
      <div className="min-w-0 flex-1">
        {/* José 20/11 «otra vez el nombre de la obra en una sola línea»: 2 líneas, no 1. */}
        <h2 data-testid="servicio-nombre" className="line-clamp-2 text-[15px] font-extrabold leading-tight text-on-surface">{props.service.name}</h2>
        {line ? <p data-testid="servicio-linea" className="truncate text-[12px] text-on-surface-variant">{line}</p> : null}
      </div>
      <LinkButton onShare={props.onShare} small />
      <MoreMenu portalUrl={props.portalUrl} />
    </div>
  );
}

/**
 * The map's head on a tablet or computer (José 20/11, design mapa-v2): the service and its tabs in
 * ONE row, «‹ Servicios», the name, its state and line, the tabs, link and «⋯». The channel above
 * already names the client: it is not repeated.
 */
function SlimWideHead(props: HeadProps & { tabBar: ReactNode }) {
  const line = serviceHeadLine(props.service);
  return (
    <div data-testid="cabecera-servicio-mapa" className="flex min-w-0 items-center gap-3 px-4 md:px-6">
      <button type="button" data-testid="volver-a-servicios" onClick={props.onBack} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg pr-2 text-[13px] font-semibold text-primary hover:bg-primary/5"><ChevronLeft size={16} /> Servicios</button>
      <div className="flex min-w-0 shrink items-center gap-2 border-l border-outline/20 pl-3">
        {/* José 20/11 «otra vez el nombre de la obra en una sola línea»: 2 líneas, no 1. */}
        <h2 data-testid="servicio-nombre" title={props.service.name} className="min-w-0 max-w-[320px] line-clamp-2 text-[15px] font-extrabold leading-tight text-on-surface">{props.service.name}</h2>
        <StatusChip service={props.service} />
        {line ? <span data-testid="servicio-linea" className="hidden whitespace-nowrap text-[12px] text-on-surface-variant lg:inline">{line}</span> : null}
      </div>
      <div className="min-w-0 flex-1">{props.tabBar}</div>
      <div className="flex shrink-0 items-center gap-2">
        <LinkButton onShare={props.onShare} small />
        <MoreMenu portalUrl={props.portalUrl} />
      </div>
    </div>
  );
}

export type ServiceShellProps = HeadProps & { compact: boolean; tabs: ServiceTabItem[]; tab: ServiceTabKey; onTab: (tab: ServiceTabKey) => void; /** The map draws edge to edge: no padding, no scroll of its own, and the head in one row (José 20/11). */ flush?: boolean; children: ReactNode };

/** The head and the tab bar: the map's one-row head when the section draws edge to edge (design mapa-v2). */
function ShellHead(props: ServiceShellProps & { onSlot: (slot: HTMLElement | null) => void }) {
  const bar = (dense: boolean) => <TabBar tabs={props.tabs} tab={props.tab} onTab={props.onTab} onSlot={props.onSlot} compact={props.compact} dense={dense} />;
  // Phone: one row in every tab (audit 20/11, ped-v2-movil), not only on the map.
  if (props.compact) return <><SlimCompactHead {...props} />{bar(true)}</>;
  // José 20/11 («sigo viendo duplicado el nombre del cliente»): the one-row head in every tab, not only the map.
  return <SlimWideHead {...props} tabBar={bar(true)} />;
}

/**
 * An open service, the same in its four sections (José 19/11, designs cc-02…cc-05): the head and
 * ONE underlined bar Pedidos · Informes · Mapa · Drive, the section's actions at its right. No
 * crumbs: «‹ Servicios» on a tablet or computer, the back arrow on a phone.
 */
export function ServiceShellWeb(props: ServiceShellProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div data-testid="detalle-servicio" className="flex min-h-0 flex-1 flex-col">
      <header data-testid="cabecera-servicio" className={`relative z-20 shrink-0 ${props.compact ? 'bg-background' : 'border-b border-outline/15 bg-surface'}`}>
        <ShellHead {...props} onSlot={setSlot} />
      </header>
      <ActionsSlot.Provider value={slot}>
        {props.flush ? props.children : (
          <div className={`min-h-0 flex-1 overflow-y-auto bg-chat-bg ${props.compact ? 'px-3 pb-10 pt-1.5' : 'p-4 md:p-6'}`}>
            <div className="flex flex-col gap-3">{props.children}</div>
          </div>
        )}
      </ActionsSlot.Provider>
    </div>
  );
}
