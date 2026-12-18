import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, ReceiptText, Truck, type LucideIcon } from 'lucide-react-native';
import { accountQuoteLine, accountServiceLine, accountSummary, byUrgency, collectionByService, creditOrderLine, dueStatus, moneyOf, quoteSheet, type AccountQuote, type CollectionRow, type SpaceClientService, type ClientAccount, type CreditOrder, type DetailStatus } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { RecordSheet } from './RecordSheet';
import { ServiceCollectionView } from './ServiceCollectionView';
import { quotePdfOf, quoteTitleOf } from './clientTabMotion';
import { RowSeparator, RowTile, Rise, ROW_LINE, ROW_TITLE, StatePill, TAB_BODY, TAB_CARD, TAB_ROW, TabLabel } from './ClientTabParts';
import { DETAIL_TONE } from './tones';
import { useFileViewer } from './useFileViewer';
import { useServiceAsk, type ServiceAskTarget } from './useServiceAsk';

const Pill = ({ label, tone }: { label: string; tone: keyof typeof DETAIL_TONE }) => <StatePill label={label} className={DETAIL_TONE[tone]} />;

/** A label and its figure in the account's box (prototype `kv`); the overdue one in red. */
function Figure(props: { label: string; value: string; tone?: 'error' }) {
  const color = props.tone === 'error' ? 'text-error' : 'text-on-surface';
  return (
    <View className="mt-2 flex-row items-center justify-between gap-3">
      <Text className={`text-[15px] ${color}`}>{props.label}</Text>
      <Text className={`text-[15px] font-bold ${color}`} adjustsFontSizeToFit numberOfLines={1}>{props.value}</Text>
    </View>
  );
}

/** «Cuenta del cliente» (f-08, One UI box): what is pending in all, what is overdue today and how many are on credit. */
function Summary({ account }: { account: ClientAccount }) {
  const summary = accountSummary(account, new Date());
  return (
    <Rise index={0} testID="resumen-cuenta" className={`${TAB_CARD} p-4`}>
      <Text className="text-[15px] font-bold text-on-surface">Cuenta del cliente</Text>
      <Text className="mt-0.5 text-[13px] text-on-surface-variant">{`${summary.onCredit} al crédito`}</Text>
      <Figure label="Total por cobrar" value={summary.pending === undefined ? '—' : moneyOf(summary.pending)} />
      <Figure label="Monto vencido" value={moneyOf(summary.overdue)} tone="error" />
    </Rise>
  );
}

/** What is owed, with its due day when it has one: past due, it is marked in red. With `onOpen` the whole row opens. */
function DebtRow(props: { index: number; testID: string; icon: LucideIcon; title: string; line: string; dueAt?: string; pending?: number; status?: DetailStatus; onOpen?: () => void }) {
  const colors = useColores();
  const due = props.dueAt && props.pending ? dueStatus(props.dueAt, new Date()) : null;
  const Icon = props.icon;
  return (
    <Rise index={props.index}>
      {props.index ? <RowSeparator /> : null}
      <Pressable testID={props.testID} disabled={!props.onOpen} onPress={props.onOpen} className={TAB_ROW}>
        <RowTile className="bg-on-surface"><Icon size={20} color={colors.surface} /></RowTile>
        <View className="min-w-0 flex-1">
          <Text className={ROW_TITLE} numberOfLines={1}>{props.title}</Text>
          {props.line ? <Text className="text-[13px] text-on-surface-variant" numberOfLines={2}>{props.line}</Text> : null}
          {props.pending !== undefined ? <Text className={`text-[14px] font-bold ${due?.tone === 'error' ? 'text-error' : 'text-on-surface'}`}>{`Debe ${moneyOf(props.pending)}`}</Text> : null}
        </View>
        {due ? <Pill label={due.label} tone={due.tone} /> : props.status ? <Pill label={props.status.label} tone={props.status.tone} /> : null}
        {props.onOpen ? <ChevronRight size={20} color={colors['on-surface-variant']} /> : null}
      </Pressable>
    </Rise>
  );
}

const CreditRow = ({ order, index }: { order: CreditOrder; index: number }) => <DebtRow index={index} testID={`credito-${order.id}`} icon={Truck} title={order.product ?? 'Pedido'} line={creditOrderLine(order, new Date())} dueAt={order.dueAt} pending={order.pending} status={order.status} />;

const ServiceRow = ({ service, index, onOpen }: { service: CollectionRow; index: number; onOpen: () => void }) => <DebtRow index={index} testID={`servicio-por-cobrar-${service.id}`} icon={ReceiptText} title={service.name} line={accountServiceLine(service, new Date())} dueAt={service.dueAt} pending={service.pending} onOpen={onOpen} />;

/** A quote (prototype `clientTab('cuenta')`): the red PDF tile, its state as a tinted pill; one tap opens its PDF. */
function QuoteRow(props: { quote: AccountQuote; index: number; onOpen: () => void }) {
  const colors = useColores();
  const { quote } = props;
  return (
    <Rise index={props.index}>
      {props.index ? <RowSeparator /> : null}
      <Pressable testID={`cotizacion-${quote.id}`} onPress={props.onOpen} className={TAB_ROW}>
        <RowTile className="bg-error"><Text className="text-[10px] font-extrabold text-on-primary">PDF</Text></RowTile>
        <View className="min-w-0 flex-1">
          <Text className={ROW_TITLE} numberOfLines={1}>{quoteTitleOf(quote)}</Text>
          <Text className={ROW_LINE} numberOfLines={1}>{accountQuoteLine(quote, new Date())}</Text>
        </View>
        <StatePill label={quote.status.label} className="bg-primary/10 text-primary" />
        <ChevronRight size={20} color={colors['on-surface-variant']} />
      </Pressable>
    </Rise>
  );
}

const Empty = ({ children }: { children: string }) => <Text className="px-4 py-4 text-[14px] text-on-surface-variant">{children}</Text>;

function AccountBody({ account, services, onOpenService }: { account: ClientAccount; services: readonly SpaceClientService[]; onOpenService: (service: CollectionRow) => void }) {
  const [quote, setQuote] = useState<AccountQuote | null>(null);
  const files = useFileViewer();
  const credit = account.creditOrders;
  const collection = collectionByService(account.services, services, new Date());
  if (!credit && !account.services && !account.quotes) return <Text className="pt-6 text-center text-[14px] text-on-surface-variant">No tienes permiso para ver la cuenta de este cliente.</Text>;
  // Lote 2 «cotización en un toque»: a quote with its PDF opens it in the app's viewer; without one, its sheet.
  const openQuote = (one: AccountQuote) => {
    const pdf = quotePdfOf(one);
    if (pdf) files.open(pdf);
    else setQuote(one);
  };
  return (
    <>
      {credit || account.services ? <Summary account={account} /> : null}
      {collection.length ? (
        <>
          <TabLabel>{`Cobranza por servicio · ${collection.length}`}</TabLabel>
          <View testID="servicios-por-cobrar" className={TAB_CARD}>
            {collection.map((service, index) => <ServiceRow key={service.id} service={service} index={index} onOpen={() => onOpenService(service)} />)}
          </View>
        </>
      ) : null}
      {credit ? (
        <>
          <TabLabel>Pedidos al crédito</TabLabel>
          <View className={TAB_CARD}>
            {credit.length ? byUrgency(credit, new Date()).map((order, index) => <CreditRow key={order.id} order={order} index={index} />) : <Empty>Sin pedidos al crédito.</Empty>}
          </View>
        </>
      ) : null}
      {account.quotes ? (
        <>
          <TabLabel>{`Cotizaciones · ${account.totals.quotes ?? account.quotes.length}`}</TabLabel>
          <View testID="cotizaciones-cliente" className={TAB_CARD}>
            {account.quotes.length ? account.quotes.map((one, index) => <QuoteRow key={one.id} quote={one} index={index} onOpen={() => openQuote(one)} />) : <Empty>Sin cotizaciones.</Empty>}
          </View>
        </>
      ) : null}
      {files.notice ? <Text className="text-center text-[13px] text-error">{files.notice}</Text> : null}
      <RecordSheet sheet={quote ? quoteSheet(quote) : null} onClose={() => setQuote(null)} onOpenFile={files.open} />
      {files.viewer}
    </>
  );
}

/**
 * «Cuenta» of a client's channel (José 30/10: where are the client's quotes;
 * design f-08): ALL its quotes, also those with no service, its orders on
 * credit and, by service, its collection, overdue first. The one place with
 * money (José 05/11): a service opens its Cobranza here, and «Servicios»
 * carries none. Asked when it opens; what Portal does not send is what that
 * person may not see.
 */
export function ClientAccountPanel(props: { target: ServiceAskTarget; services: readonly SpaceClientService[]; /** The channel's chat, for Obrix's voice in a service's collection. */ chatId?: string }) {
  const [round, setRound] = useState(0);
  const [opened, setOpened] = useState<CollectionRow | null>(null);
  const answer = useServiceAsk('account', props.target, props.target.clientId, round);
  const askAgain = useCallback(() => setRound((count) => count + 1), []);
  const back = useCallback(() => setOpened(null), []);
  if (opened) return <ServiceCollectionView target={props.target} service={opened} {...(props.chatId ? { chatId: props.chatId } : {})} onBack={back} onPaid={askAgain} />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" testID="cuenta-cliente" contentContainerStyle={TAB_BODY}>
      {answer === null ? <View testID="cuenta-cargando" className="h-40 rounded-[26px] bg-surface" /> : null}
      {answer?.ok ? <AccountBody account={answer.value} services={props.services} onOpenService={setOpened} /> : null}
      {answer && !answer.ok ? <Text testID="cuenta-fallo" className="rounded-[26px] bg-surface p-4 text-[15px] font-semibold text-on-surface">{answer.message}</Text> : null}
    </ScrollView>
  );
}
