import { useCallback, useState } from 'react';
import { accountQuoteLine, accountServiceLine, accountSummary, byUrgency, collectionByService, creditOrderLine, dueStatus, moneyOf, quoteSheet, type AccountQuote, type CollectionRow, type SpaceClientService, type ClientAccount, type CreditOrder, type DetailStatus } from '@lilachat/shared';
import { ChevronRight, ReceiptText, Truck, type LucideIcon } from 'lucide-react';
import { RecordSheetWeb } from './RecordSheetWeb';
import { ServiceCollectionWeb } from './ServiceCollectionWeb';
import { usePortalFileViewer } from './PortalFileViewer';
import { quotePdfOf, quoteTitleOf } from './clientTabMotion';
import { Rise, RowSeparator, RowTile, ROW_LINE, ROW_TITLE, StatePill, TAB_BODY, TAB_CARD, TAB_ROW, TAB_SCROLL, TabLabel } from './ClientTabPartsWeb';
import { DETAIL_TONE } from './tones';
import { useServiceAsk, type ServiceAskTarget } from './useServiceAsk';

const Pill = ({ label, tone }: { label: string; tone: keyof typeof DETAIL_TONE }) => <StatePill label={label} className={DETAIL_TONE[tone]} />;

/** A label and its figure in the account's box (prototype `kv`); the overdue one in red. */
const Figure = (props: { label: string; value: string; error?: boolean }) => (
  <p className={`mt-2 flex items-center justify-between gap-3 text-[15px] ${props.error ? 'text-error' : ''}`}><span>{props.label}</span><b className="tabular-nums">{props.value}</b></p>
);

/** «Cuenta del cliente» (f-08, One UI box): what is pending in all, what is overdue today and how many are on credit. */
function Summary({ account }: { account: ClientAccount }) {
  const summary = accountSummary(account, new Date());
  return (
    <Rise index={0} as="section" testId="resumen-cuenta" className={`${TAB_CARD} p-4`}>
      <h3 className="text-[15px] font-bold">Cuenta del cliente</h3>
      <p className="mt-0.5 text-[13px] text-on-surface-variant">{`${summary.onCredit} al crédito`}</p>
      <Figure label="Total por cobrar" value={summary.pending === undefined ? '—' : moneyOf(summary.pending)} />
      <Figure label="Monto vencido" value={moneyOf(summary.overdue)} error />
    </Rise>
  );
}

/** What is owed, with its due day when it has one: past due, it is marked in red. With `onOpen` the whole row opens. */
function DebtRow(props: { index: number; testId: string; icon: LucideIcon; title: string; line: string; dueAt?: string; pending?: number; status?: DetailStatus; onOpen?: () => void }) {
  const due = props.dueAt && props.pending ? dueStatus(props.dueAt, new Date()) : null;
  const Icon = props.icon;
  const body = (
    <>
      <RowTile className="bg-on-surface text-background"><Icon size={20} /></RowTile>
      <span className="min-w-0 flex-1">
        <span className={ROW_TITLE}>{props.title}</span>
        {props.line ? <span className="block text-[13px] text-on-surface-variant">{props.line}</span> : null}
        {props.pending !== undefined ? <span className={`block text-[14px] font-bold tabular-nums ${due?.tone === 'error' ? 'text-error' : ''}`}>{`Debe ${moneyOf(props.pending)}`}</span> : null}
      </span>
      {due ? <Pill label={due.label} tone={due.tone} /> : props.status ? <Pill label={props.status.label} tone={props.status.tone} /> : null}
      {props.onOpen ? <ChevronRight size={20} className="shrink-0 text-on-surface-variant" /> : null}
    </>
  );
  return (
    <Rise index={props.index} as="li" testId={props.testId}>
      {props.index ? <RowSeparator /> : null}
      {props.onOpen ? <button type="button" onClick={props.onOpen} className={`${TAB_ROW} hover:bg-on-surface/5`}>{body}</button> : <div className={TAB_ROW}>{body}</div>}
    </Rise>
  );
}

const CreditRow = ({ order, index }: { order: CreditOrder; index: number }) => <DebtRow index={index} testId={`credito-${order.id}`} icon={Truck} title={order.product ?? 'Pedido'} line={creditOrderLine(order, new Date())} dueAt={order.dueAt} pending={order.pending} status={order.status} />;

const ServiceRow = ({ service, index, onOpen }: { service: CollectionRow; index: number; onOpen: () => void }) => <DebtRow index={index} testId={`servicio-por-cobrar-${service.id}`} icon={ReceiptText} title={service.name} line={accountServiceLine(service, new Date())} dueAt={service.dueAt} pending={service.pending} onOpen={onOpen} />;

/** A quote (prototype `clientTab('cuenta')`): the red PDF tile, its state as a tinted pill; one tap opens its PDF. */
function QuoteRow(props: { quote: AccountQuote; index: number; onOpen: () => void }) {
  const { quote } = props;
  return (
    <Rise index={props.index} as="li">
      {props.index ? <RowSeparator /> : null}
      <button type="button" data-testid={`cotizacion-${quote.id}`} onClick={props.onOpen} className={`${TAB_ROW} hover:bg-on-surface/5`}>
        <RowTile className="bg-error text-[10px] font-extrabold text-on-primary">PDF</RowTile>
        <span className="min-w-0 flex-1"><span className={ROW_TITLE}>{quoteTitleOf(quote)}</span><span className={ROW_LINE}>{accountQuoteLine(quote, new Date())}</span></span>
        <StatePill label={quote.status.label} className="bg-primary/10 text-primary" />
        <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
      </button>
    </Rise>
  );
}

const Empty = ({ children }: { children: string }) => <p className="px-4 py-4 text-sm text-on-surface-variant">{children}</p>;

function AccountBody({ account, services, onOpenService }: { account: ClientAccount; services: readonly SpaceClientService[]; onOpenService: (service: CollectionRow) => void }) {
  const [quote, setQuote] = useState<AccountQuote | null>(null);
  const viewer = usePortalFileViewer();
  const credit = account.creditOrders;
  const collection = collectionByService(account.services, services, new Date());
  if (!credit && !account.services && !account.quotes) return <p className="pt-6 text-center text-sm text-on-surface-variant">No tienes permiso para ver la cuenta de este cliente.</p>;
  // Lote 2 «cotización en un toque»: a quote with its PDF opens it in the app's viewer; without one, its sheet.
  const openQuote = (one: AccountQuote) => {
    const pdf = quotePdfOf(one);
    if (pdf) viewer.open(pdf);
    else setQuote(one);
  };
  return (
    <>
      {credit || account.services ? <Summary account={account} /> : null}
      {collection.length ? (
        <section data-testid="servicios-por-cobrar" className="flex flex-col gap-2">
          <TabLabel>{`Cobranza por servicio · ${collection.length}`}</TabLabel>
          <ul className={TAB_CARD}>{collection.map((service, index) => <ServiceRow key={service.id} service={service} index={index} onOpen={() => onOpenService(service)} />)}</ul>
        </section>
      ) : null}
      {credit ? (
        <section className="flex flex-col gap-2">
          <TabLabel>Pedidos al crédito</TabLabel>
          {credit.length ? <ul className={TAB_CARD}>{byUrgency(credit, new Date()).map((order, index) => <CreditRow key={order.id} order={order} index={index} />)}</ul> : <div className={TAB_CARD}><Empty>Sin pedidos al crédito.</Empty></div>}
        </section>
      ) : null}
      {account.quotes ? (
        <section data-testid="cotizaciones-cliente" className="flex flex-col gap-2">
          <TabLabel>{`Cotizaciones · ${account.totals.quotes ?? account.quotes.length}`}</TabLabel>
          {account.quotes.length ? <ul className={TAB_CARD}>{account.quotes.map((one, index) => <QuoteRow key={one.id} quote={one} index={index} onOpen={() => openQuote(one)} />)}</ul> : <div className={TAB_CARD}><Empty>Sin cotizaciones.</Empty></div>}
        </section>
      ) : null}
      {quote ? <RecordSheetWeb sheet={quoteSheet(quote)} onClose={() => setQuote(null)} onOpenFile={viewer.open} /> : null}
      {viewer.viewer}
    </>
  );
}

/**
 * «Cuenta» of a client's channel (José 30/10: where are the client's quotes;
 * design f-08): ALL its quotes, its orders on credit and, by service, its
 * collection, overdue first. The one place with money (José 05/11): a service
 * opens its Cobranza here, and «Servicios» carries none.
 */
export function ClientAccountWeb(props: { target: ServiceAskTarget; services: readonly SpaceClientService[]; /** The client's channel, for Obrix's microphone in a service's «Cuenta». */ chatId?: string }) {
  const [round, setRound] = useState(0);
  const [opened, setOpened] = useState<CollectionRow | null>(null);
  const answer = useServiceAsk('account', props.target, props.target.clientId, round);
  const askAgain = useCallback(() => setRound((count) => count + 1), []);
  return (
    <div data-testid="cuenta-cliente" className={TAB_SCROLL}>
      <div className={TAB_BODY}>
        {opened ? <ServiceCollectionWeb target={props.target} service={opened} onBack={() => setOpened(null)} onPaid={askAgain} chatId={props.chatId} /> : null}
        {!opened && answer === null ? <div data-testid="cuenta-cargando" className={`h-40 animate-pulse ${TAB_CARD}`} /> : null}
        {!opened && answer?.ok ? <AccountBody account={answer.value} services={props.services} onOpenService={setOpened} /> : null}
        {!opened && answer && !answer.ok ? <p data-testid="cuenta-fallo" className={`${TAB_CARD} p-4 text-sm font-semibold`}>{answer.message}</p> : null}
      </div>
    </div>
  );
}
