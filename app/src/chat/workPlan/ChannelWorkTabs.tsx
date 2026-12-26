import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, ScrollView, Text, ToastAndroid, useWindowDimensions, View } from 'react-native';
import { ClipboardList, ListChecks, MessageCircle, MessagesSquare, ReceiptText, Wallet, type LucideIcon } from 'lucide-react-native';
import { CHANNEL_TAB_LABELS, channelLinksOf, channelTabsFor, checklistHoldsPending, checklistMembers, noticeOf, pendingTasks, serviceTakesScreen, withoutApps, type ChannelLinks, type ChannelTab, type ShortcutRow, type ShortcutValues, type SpaceClient, type WorkStage } from '@lilachat/shared';
import { useWorkPlan } from './useWorkPlan';
import { runShortcut, submitAppForm } from '../commands/commandsApi';
import { getSocket } from '../socketClient';
import { WorkPlanPanel } from './WorkPlanPanel';
import { PendingPanel } from './WorkListsPanels';
import { TaskDetailSheet, type OpenTask } from './TaskDetailSheet';
import { useClientOfChat, useClientRecords } from '../../spaces/clients/useSpaceClients';
import { ArchivedClientBanner, ArchivedComposerNote, ClientServices } from '../../spaces/clients/ClientChannelParts';
import { ChecklistSegments } from './ChecklistSegments';
import { ClientAccountPanel } from '../../spaces/clients/ClientAccountPanel';
import type { ServiceAskTarget } from '../../spaces/clients/useServiceAsk';
import { useColores } from '../../ui/tema';
import { useChannelWhatsapp, type ChannelWhatsapp, type OpenThread } from '../../spaces/clients/whatsapp/useClientWhatsapp';
import { ClientWhatsappPanel } from '../../spaces/clients/whatsapp/ClientWhatsapp';
import type { ChatMessage } from '../useChat';
import { useAvailableWidth } from '../../ui/availableWidth';

type Tab = ChannelTab;
const COVER = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, elevation: 10 } as const;

/** A card's `open: { route: 'service' }` (agentes, 20/11): jumps to «Servicios» by service id, no order lookup. */
function useServiceFocus(setTab: (tab: Tab) => void) {
  const [focusServiceId, setFocusServiceId] = useState<string | null>(null);
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const clearServiceFocus = useCallback(() => setFocusServiceId(null), []);
  const openService = useCallback((serviceId: string, reportId?: string) => {
    setFocusServiceId(serviceId);
    setFocusReportId(reportId ?? null);
    setTab('services');
  }, [setTab]);
  return { focusServiceId, focusReportId, clearServiceFocus, openService };
}

/** The tab bar's badges and which one gets the red dot of overdue tasks. */
function channelBadges(client: SpaceClient, holdsPending: boolean, open: number, counter: string | null): { badges: Partial<Record<Tab, string | null>>; overdueOn: Tab } {
  const badges: Partial<Record<Tab, string | null>> = { services: client.services.length ? String(client.services.length) : null, checklist: holdsPending ? (open ? String(open) : null) : counter };
  return { badges, overdueOn: holdsPending ? 'checklist' : 'pending' };
}

/** Android's BACK on a tab other than the chat goes back to it first; the last listener added runs first. */
function useChannelTabBack(tab: Tab, setTab: (tab: Tab) => void): void {
  useEffect(() => {
    if (tab === 'chat') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setTab('chat');
      return true;
    });
    return () => subscription.remove();
  }, [tab, setTab]);
}

/**
 * «Chat · Checklist» of a channel (pending 21, design e2-17). The tabs go under
 * the header; the checklist covers the conversation in its own area, so the
 * chat keeps its place and its keyboard when you go back. Only in a space's
 * channels: elsewhere the pieces are `null`. A client's channel (pending 21,
 * design f-03) adds «Servicios N», and archived its banner and the note over
 * the composer. An open service takes the whole chat, header included (José
 * 06/11), and its Drive lives there; the channel's files are in its media.
 */
export function useChannelWork(params: { enabled: boolean; jwt: string; chatId: string; channelName: string; yo: string; names: ReadonlyMap<string, string>; apps: ReadonlySet<string>; spaceId?: string; onOpenRecord?: (seq: number) => void; /** The client channel's buttons: a link is made with its action, in the chat (José 31/10). */ actions?: readonly ShortcutRow[]; runAction?: (row: ShortcutRow, values: ShortcutValues) => unknown; /** The chat's messages: the WhatsApp sheet's thumbnails, and its newest photo or video reads the marks again (José 23/12). */ messages?: readonly ChatMessage[]; /** The open thread: «Enviar al grupo» from it (José 25/12). */ thread?: OpenThread }): { tabs: ReactNode; panel: ReactNode; note: ReactNode; client: SpaceClient | null; /** An open service: the chat's header steps aside. */ fullScreen: boolean; /** José 23/12: the WhatsApp marks under the bubbles and the selection bar's «Enviar al grupo de WhatsApp». */ whatsapp: Pick<ChannelWhatsapp, 'marks' | 'sendToGroup'>; openOrderCard?: (seq: number) => void; openService?: (serviceId: string, reportId?: string) => void } {
  const [tab, setTab] = useState<Tab>('chat');
  const [serviceOpen, setServiceOpen] = useState(false);
  // An order's card sends to «Servicios» with its message; the panel clears it once it opened the order.
  const [focusSeq, setFocusSeq] = useState<number | null>(null);
  const clearFocus = useCallback(() => setFocusSeq(null), []);
  const openOrderCard = useCallback((seq: number) => {
    setFocusSeq(seq);
    setTab('services');
  }, []);
  const { focusServiceId, focusReportId, clearServiceFocus, openService } = useServiceFocus(setTab);
  const client = useClientOfChat(params.chatId);
  const records = useClientRecords(params.jwt, params.spaceId, client?.id, tab === 'services');
  const plan = useWorkPlan(params.jwt, params.chatId, params.enabled && Boolean(client), params.yo);
  // One target per channel, not per render: the screens under it ask Portal again when it changes (the after photo was lost on the way back from the camera, 11/11).
  const clientId = client?.id;
  const target = useMemo<ServiceAskTarget | null>(() => (params.spaceId && clientId ? { jwt: params.jwt, spaceId: params.spaceId, clientId } : null), [params.jwt, params.spaceId, clientId]);
  const [openTask, setOpenTask] = useState<OpenTask | null>(null);
  // José 19/11: a phone gets the service over the whole screen and «Pendientes» inside «Checklist» (designs cc-02, cc-06).
  const screen = useWindowDimensions();
  const paneWidth = useAvailableWidth();
  const compact = serviceTakesScreen(paneWidth, screen.height);
  useChannelTabBack(tab, setTab);
  // José 23/12: the client's WhatsApp group — its tab, last, and the send sheet an admin opens by hand (never on its own).
  const channelWhatsapp = useChannelWhatsapp(params.enabled, client, target, params.chatId, params.messages, params.thread);
  const { hasWhatsapp, openSheet } = channelWhatsapp;
  // The tab's «Enviar»: back to the chat, with the send sheet open on what waited (and a retry's message, José 26/12).
  const sendPending = useCallback((seqs: number[], message?: string) => {
    setTab('chat');
    openSheet(seqs, message);
  }, [openSheet]);
  // José 29/10: Checklist and Pendientes belong to a client's channel only; José 06/11: the Checklist, to its admins.
  if (!params.enabled || !client) return { tabs: null, panel: null, note: null, client: null, openOrderCard: undefined, openService: undefined, fullScreen: false, whatsapp: { marks: null } };
  const counter = plan.summary && plan.summary.total ? `${plan.summary.done}/${plan.summary.total}` : null;
  const stages = plan.stages ?? [];
  const nameOf = (userId: string) => params.names.get(userId) ?? 'Alguien';
  const people = withoutApps(params.names, params.apps);
  const toMessage = (seq: number) => {
    setTab('chat');
    params.onOpenRecord?.(seq);
  };
  // Its form opens over the chat, where «Enviar al canal» can post the link.
  const links = channelLinksOf(params.actions ?? [], (row, values) => {
    setTab('chat');
    void params.runAction?.(row, values);
  }, (row, values) => ({
    open: () => runShortcut(params.jwt, { chatId: params.chatId }, row, values),
    submit: (commandId, answers) => submitAppForm(params.jwt, { chatId: params.chatId }, commandId, answers),
    notice: (commandId) => noticeOf(getSocket(), commandId),
  }));
  const allowed = channelTabsFor(client.access, stages.length > 0, compact, hasWhatsapp);
  const holdsPending = checklistHoldsPending(client.access, stages.length > 0, compact);
  const open = pendingTasks(stages, new Date()).length;
  // A tab the access no longer gives (an admin just restricted me) falls back to the chat.
  const shown = allowed.includes(tab) ? tab : 'chat';
  const { badges, overdueOn } = channelBadges(client, holdsPending, open, counter);
  const tabs = (
    <>
      {/* José 06/11: Chat · Cuenta · Servicios · Checklist · Pendientes; Cuenta only with money. */}
      {/* One UI (José 15/12, prototype `.tabs`): pills of 34 dp with their icon, padding 0 12 8, gap 6. */}
      <ScrollView testID="pestanas-canal" horizontal showsHorizontalScrollIndicator={false} className="flex-grow-0 bg-background" contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8, gap: 6 }}>
        {allowed.map((key) => <TabButton key={key} icon={TAB_ICONS[key]} label={CHANNEL_TAB_LABELS[key]} badge={badges[key]} dot={key === overdueOn && Boolean(plan.summary?.overdue)} active={shown === key} onPress={() => setTab(key)} testID={`pestana-canal-${key}`} />)}
      </ScrollView>
      <ArchivedClientBanner client={client} />
    </>
  );
  const fullScreen = shown === 'services' && serviceOpen && compact;
  const layout = { compact, holdsPending, counts: { pending: open ? String(open) : '', plan: counter ?? '' } };
  const panel = <ChannelPanels fullScreen={fullScreen} layout={layout} onServiceOpen={setServiceOpen} shown={shown} focusSeq={focusSeq} clearFocus={clearFocus} focusServiceId={focusServiceId} focusReportId={focusReportId} clearServiceFocus={clearServiceFocus} client={client} records={records} plan={plan} stages={stages} target={target} people={people} params={params} nameOf={nameOf} toMessage={toMessage} openTask={openTask} setOpenTask={setOpenTask} links={links} whatsapp={{ ...channelWhatsapp, sendPending }} />;
  const note = (
    <>
      <ArchivedComposerNote client={client} />
      {channelWhatsapp.sheet}
    </>
  );
  return { tabs, panel, note, client, openOrderCard: allowed.includes('services') ? openOrderCard : undefined, openService: allowed.includes('services') ? openService : undefined, fullScreen, whatsapp: { marks: channelWhatsapp.marks, sendToGroup: channelWhatsapp.sendToGroup } };
}

type ChannelWorkParams = Parameters<typeof useChannelWork>[0];

/** The open tab's panel of a client's channel, and the task sheet over it. */
/** What the device changes (José 19/11): a phone holds «Pendientes» in «Checklist» and shows them over «Servicios». */
type ChannelLayout = { compact: boolean; holdsPending: boolean; counts: { pending: string; plan: string } };

function ChannelPanels(props: { fullScreen: boolean; layout: ChannelLayout; onServiceOpen: (open: boolean) => void; shown: Tab; focusSeq: number | null; clearFocus: () => void; focusServiceId: string | null; focusReportId: string | null; clearServiceFocus: () => void; client: SpaceClient; records: ReturnType<typeof useClientRecords>; plan: ReturnType<typeof useWorkPlan>; stages: WorkStage[]; target: ServiceAskTarget | null; people: ReadonlyMap<string, string>; params: ChannelWorkParams; nameOf: (userId: string) => string; toMessage: (seq: number) => void; openTask: OpenTask | null; setOpenTask: (task: OpenTask | null) => void; links: ChannelLinks; whatsapp: ChannelWhatsapp & { sendPending: (seqs: number[], message?: string) => void } }) {
  const { shown, client, plan, stages, target, params, nameOf, toMessage, setOpenTask } = props;
  const members = checklistMembers(props.people, params.yo);
  const rowAccess = { admin: Boolean(client.access?.admin), yo: params.yo, jwt: params.jwt, chatId: params.chatId, onChanged: () => void plan.reload() };
  // José 06/11: «Publicar informe» went under the three Android buttons; every panel ends above them.
  const insets = useSafeAreaInsets();
  const cover = { ...COVER, paddingBottom: insets.bottom, paddingTop: props.fullScreen ? insets.top : 0 };
  return (
    <>
      {shown === 'services' ? (
        <View className="bg-fondo-chat" style={cover}>
          <ClientServices onServiceOpen={props.onServiceOpen} compact={props.layout.compact} client={client} records={props.records} target={target} members={props.people} me={params.yo} links={props.links} focusSeq={props.focusSeq} onFocused={props.clearFocus} focusServiceId={props.focusServiceId} focusReportId={props.focusReportId} onServiceFocused={props.clearServiceFocus} />
        </View>
      ) : null}
      {shown === 'whatsapp' ? <View className="bg-fondo-chat" style={cover}><ClientWhatsappPanel view={props.whatsapp.whatsapp.view} target={props.whatsapp.whatsappTarget} chatId={props.params.chatId} messages={props.whatsapp.messages} onChanged={() => void props.whatsapp.whatsapp.reload()} onSendPending={props.whatsapp.sendPending} /></View> : null}
      {shown === 'account' && target ? <View className="bg-fondo-chat" style={cover}><ClientAccountPanel target={target} services={client.services} chatId={params.chatId} /></View> : null}
      {shown === 'checklist' ? (
        <View className="bg-fondo-chat" style={cover}>
          {props.layout.holdsPending ? (
            <ChecklistSegments counts={props.layout.counts} pending={<PendingPanel stages={stages} nameOf={nameOf} access={rowAccess} onOpen={setOpenTask} />} plan={<WorkPlanPanel plan={plan} jwt={params.jwt} yo={params.yo} nameOf={nameOf} members={members} onStartFailed={(message) => ToastAndroid.show(message, ToastAndroid.SHORT)} onOpenTask={setOpenTask} />} />
          ) : <WorkPlanPanel plan={plan} jwt={params.jwt} yo={params.yo} nameOf={nameOf} members={members} onStartFailed={(message) => ToastAndroid.show(message, ToastAndroid.SHORT)} onOpenTask={setOpenTask} />}
        </View>
      ) : null}
      {shown === 'pending' ? <View className="bg-fondo-chat" style={cover}><PendingPanel stages={stages} nameOf={nameOf} access={rowAccess} onOpen={setOpenTask} /></View> : null}
      <TaskDetailSheet open={props.openTask} admin={Boolean(client.access?.admin)} stages={stages} channelName={params.channelName} jwt={params.jwt} chatId={params.chatId} yo={params.yo} nameOf={nameOf} members={members} onChanged={() => void plan.reload()} onOpenMessage={toMessage} onClose={() => setOpenTask(null)} />
    </>
  );
}

/** Prototype `CLIENT_TABS`: forum, account_balance_wallet, receipt_long, checklist, pending_actions. */
const TAB_ICONS: Record<Tab, LucideIcon> = { chat: MessagesSquare, account: Wallet, services: ReceiptText, checklist: ListChecks, pending: ClipboardList, whatsapp: MessageCircle };

/** A tab of the channel (prototype `.tabs button`): a pill of 34 dp, 13 bold, its icon of 18; the open one tinted. */
function TabButton(props: { icon: LucideIcon; label: string; badge?: string | null; dot?: boolean; active: boolean; onPress: () => void; testID: string }) {
  const colors = useColores();
  const Icon = props.icon;
  return (
    <Pressable testID={props.testID} onPress={props.onPress} accessibilityRole="tab" accessibilityState={{ selected: props.active }} hitSlop={{ top: 5, bottom: 5 }} className={`h-[34px] flex-row items-center gap-1.5 rounded-[17px] px-3.5 ${props.active ? 'bg-primary/10' : ''}`}>
      <Icon size={18} color={props.active ? colors.primary : colors['on-surface-variant']} />
      <Text className={`text-[13px] font-bold ${props.active ? 'text-primary' : 'text-on-surface-variant'}`}>{props.label}</Text>
      {props.badge ? <Text className="rounded-full bg-primary/10 px-1.5 text-[11px] font-bold text-primary">{props.badge}</Text> : null}
      {props.dot ? <View testID={`${props.testID}-vencidos`} className="h-2 w-2 rounded-full bg-error" /> : null}
    </Pressable>
  );
}
