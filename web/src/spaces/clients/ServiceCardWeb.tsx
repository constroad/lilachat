import { ChevronRight, ExternalLink, Link2, ReceiptText } from 'lucide-react';
import { CLIENT_SERVICE_STATUS_LABELS, serviceCardFacts, type ServiceCardFacts, type SpaceClientService } from '@lilachat/shared';
import { useCompactShell } from './ServiceShellWeb';
import { Rise, RowSeparator, RowTile, StatePill, TAB_ROW } from './ClientTabPartsWeb';
import { STATUS_TONE } from './tones';

const ACCENT: Record<SpaceClientService['status'], string> = { pending: 'border-l-warning', in_progress: 'border-l-primary', completed: 'border-l-en-linea', rejected: 'border-l-error' };
/** What a column says when Portal did not send its figure: never a made-up number. */
const MISSING = '—';
const KICKER = 'block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-variant';

function StatusPill({ service }: { service: SpaceClientService }) {
  return <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STATUS_TONE[service.status]}`}>{service.stage_label || CLIENT_SERVICE_STATUS_LABELS[service.status]}</span>;
}

function ProgressBar({ progress }: { progress: number }) {
  return <span className="block h-1.5 overflow-hidden rounded-full bg-surface-variant"><span className="block h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></span>;
}

function FigureColumn(props: { label: string; value?: number; testId: string }) {
  return (
    <span className="flex flex-col items-center border-l border-outline/15 px-4">
      <span className={KICKER}>{props.label}</span>
      <span data-testid={props.testId} className="text-xl font-extrabold tabular-nums text-on-surface">{props.value ?? MISSING}</span>
    </span>
  );
}

/** Design cc-01 on a tablet or a computer: one row with the name, the progress and the figures in columns. */
function WideSummary({ service, facts }: { service: SpaceClientService; facts: ServiceCardFacts }) {
  return (
    <span className="grid grid-cols-[minmax(0,1.6fr)_minmax(7rem,0.8fr)_auto_auto_minmax(0,1.4fr)] items-center gap-3">
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-bold text-on-surface">{service.name}</span>
        {facts.startLine ? <span data-testid={`inicio-servicio-${service.id}`} className="mt-1 block text-[12px] text-on-surface-variant">{facts.startLine}</span> : null}
      </span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="flex items-center gap-2"><StatusPill service={service} />{service.progress !== undefined ? <span className="text-[13px] font-bold tabular-nums">{`${service.progress} %`}</span> : null}</span>
        {service.progress !== undefined ? <ProgressBar progress={service.progress} /> : null}
      </span>
      <FigureColumn label="Pedidos" value={facts.ordersCount} testId={`pedidos-servicio-${service.id}`} />
      <FigureColumn label="Informes" value={facts.reportsCount} testId={`informes-servicio-${service.id}`} />
      <span className="min-w-0 border-l border-outline/15 pl-4">
        <span className={KICKER}>Último movimiento</span>
        <span data-testid={`movimiento-servicio-${service.id}`} className="block truncate text-[14px] text-on-surface">{facts.lastActivity ? `${facts.lastActivity.when} · ${facts.lastActivity.text}` : MISSING}</span>
      </span>
    </span>
  );
}

/** «5 pedidos · 9 informes · 64 %» (prototype `.t2`), only with what came. */
function FactsLine({ service, facts }: { service: SpaceClientService; facts: ServiceCardFacts }) {
  const parts: { key: string; text: string; testId: string }[] = [
    ...(facts.ordersLabel ? [{ key: 'orders', text: facts.ordersLabel, testId: `pedidos-servicio-${service.id}` }] : []),
    ...(facts.reportsLabel ? [{ key: 'reports', text: facts.reportsLabel, testId: `informes-servicio-${service.id}` }] : []),
    ...(service.progress !== undefined ? [{ key: 'progress', text: `${service.progress} %`, testId: `avance-servicio-${service.id}` }] : []),
  ];
  if (!parts.length) return null;
  return <span className="block text-[14px] text-on-surface-variant">{parts.map((part, index) => <span key={part.key}>{index ? ' · ' : ''}<span data-testid={part.testId} className="tabular-nums">{part.text}</span></span>)}</span>;
}

/**
 * One UI on a phone (José 15/12, prototype `clientTab('servicios')`): a row of the services' card
 * with the ink tile, the name, «N pedidos · N informes · avance», its start and last movement, the
 * state as a pill and the chevron.
 */
function CompactRow({ service, facts, canOpen }: { service: SpaceClientService; facts: ServiceCardFacts; canOpen: boolean }) {
  return (
    <>
      <RowTile className="bg-on-surface text-background"><ReceiptText size={20} /></RowTile>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-bold text-on-surface">{service.name}</span>
        <FactsLine service={service} facts={facts} />
        {/* José 31/10: «la lista de servicios no muestra la fecha». */}
        {facts.startLine ? <span data-testid={`inicio-servicio-${service.id}`} className="block text-[12px] text-on-surface-variant">{facts.startLine}</span> : null}
        {facts.lastActivity ? <span data-testid={`movimiento-servicio-${service.id}`} className="block truncate text-[12px] text-on-surface-variant">{`Último movimiento: ${facts.lastActivity.text} · ${facts.lastActivity.when}`}</span> : null}
        {!canOpen && service.url ? <span className="block text-[13px] font-semibold text-primary">Ver en el Portal</span> : null}
      </span>
      <StatePill label={service.stage_label || CLIENT_SERVICE_STATUS_LABELS[service.status]} className={STATUS_TONE[service.status]} />
      {canOpen ? <ChevronRight size={20} className="shrink-0 text-on-surface-variant" /> : service.url ? <ExternalLink size={18} className="shrink-0 text-primary" /> : null}
    </>
  );
}

/**
 * A service of «Servicios» (José 19/11, design cc-01): a row with columns on a tablet or a
 * computer, a card on a phone. It opens the service; without the space (no way to ask), its
 * Portal link. «Enlace del servicio» stays on it (José 31/10).
 */
export function ServiceCard(props: { service: SpaceClientService; canOpen: boolean; onOpen: () => void; onShare?: () => void; /** Its place in the phone's card: the line over it and its rise. */ index?: number }) {
  const { service } = props;
  const compact = useCompactShell();
  const facts = serviceCardFacts(service, new Date());
  if (compact) {
    const index = props.index ?? 0;
    const row = <CompactRow service={service} facts={facts} canOpen={props.canOpen} />;
    return (
      <Rise index={index} as="li" testId={`servicio-${service.id}`}>
        {index ? <RowSeparator /> : null}
        {props.canOpen ? (
          <button type="button" data-testid={`abrir-servicio-${service.id}`} onClick={props.onOpen} className={`${TAB_ROW} hover:bg-on-surface/5`}>{row}</button>
        ) : service.url ? (
          <a href={service.url} target="_blank" rel="noreferrer" data-testid={`abrir-servicio-${service.id}`} className={TAB_ROW}>{row}</a>
        ) : <div className={TAB_ROW}>{row}</div>}
        {props.onShare ? <button type="button" data-testid={`enlace-servicio-${service.id}`} onClick={props.onShare} className="mb-2.5 ml-[72px] inline-flex h-[34px] items-center gap-1.5 rounded-[17px] border border-outline/25 px-3 text-[13px] font-bold text-primary hover:bg-on-surface/5"><Link2 size={14} /> Enlace del servicio</button> : null}
      </Rise>
    );
  }
  return (
    <article data-testid={`servicio-${service.id}`} className={`rounded-card border-[1.5px] border-l-4 border-outline/15 bg-surface p-4 shadow-sm hover:shadow-md md:border-y-0 md:border-r-0 ${ACCENT[service.status]}`}>
      {props.canOpen ? (
        <button type="button" data-testid={`abrir-servicio-${service.id}`} onClick={props.onOpen} className="block w-full text-left"><WideSummary service={service} facts={facts} /></button>
      ) : (
        <div>
          <WideSummary service={service} facts={facts} />
          {service.url ? <a href={service.url} target="_blank" rel="noreferrer" data-testid={`abrir-servicio-${service.id}`} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary"><ExternalLink size={14} /> Ver en el Portal</a> : null}
        </div>
      )}
      {props.onShare ? <button type="button" data-testid={`enlace-servicio-${service.id}`} onClick={props.onShare} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline/20 px-3 text-[12px] font-semibold text-primary hover:bg-background"><Link2 size={14} /> Enlace del servicio</button> : null}
    </article>
  );
}
