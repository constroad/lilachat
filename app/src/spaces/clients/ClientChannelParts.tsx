import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Archive, FolderOpen, Link2, MoreVertical, Search, ShieldCheck, type LucideIcon } from 'lucide-react-native';
import { archivedBanner, ARCHIVED_COMPOSER_NOTE, clientChannelMenuOf, filterServices, serviceAccessOf, serviceSegmentsOf, orderFocusOf, type ChannelLinks, type ClientChannelMenuKey, type ServiceFilter, type ClientRecord, type SpaceClient, type SpaceClientService } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { ClientAccessScreens, useClientAccess } from './ClientAccess';
import { Sheet } from '../../ui/Sheet';
import { ServiceDetailView } from './ServiceDetailView';
import { ServiceCard } from './ServiceCard';
import { FilterChip, TAB_BODY, TAB_CARD } from './ClientTabParts';
import { prefetchServiceDetails } from './savedServiceAnswers';
import { prepareReportTypes } from './reports/reportQueueStore';
import type { ServiceAskTarget } from './useServiceAsk';

/** The parts of a client's channel (design f-03): the archived banner, the note over the composer and «Servicios». */
export function ArchivedClientBanner(props: { client: SpaceClient }) {
  const colors = useColores();
  const banner = archivedBanner(props.client);
  if (!banner) return null;
  return (
    <View testID="aviso-cliente-archivado" className="flex-row gap-3 border-b border-outline/10 bg-surface-variant px-4 py-3">
      <Archive size={20} color={colors['on-surface-variant']} />
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-bold text-on-surface">{banner.title}</Text>
        <Text className="text-[13px] text-on-surface-variant">{banner.body}</Text>
      </View>
    </View>
  );
}

export function ArchivedComposerNote(props: { client: SpaceClient | null }) {
  return props.client && !props.client.live ? <Text testID="nota-archivado" className="bg-background pt-2 text-center text-[13px] text-on-surface-variant">{ARCHIVED_COMPOSER_NOTE}</Text> : null;
}

function ServiceFilters(props: { query: string; onQuery: (query: string) => void; filter: ServiceFilter; onFilter: (filter: ServiceFilter) => void; counts: Record<ServiceFilter, number>; /** The channel's menu, on the search's row (José 28/11). */ menu: ReactNode }) {
  const colors = useColores();
  return (
    <View className="gap-2.5">
      <View className="flex-row items-center gap-2">
        <View className="h-11 flex-1 flex-row items-center gap-2 rounded-[22px] bg-surface px-3.5">
          <Search size={16} color={colors['on-surface-variant']} />
          <TextInput testID="buscar-servicio" value={props.query} onChangeText={props.onQuery} placeholder="Buscar servicio" placeholderTextColor={colors['on-surface-variant']} className="flex-1 text-[14px] text-on-surface" />
        </View>
        {props.menu}
      </View>
      {/* Design cc-01 in One UI (prototype `.filters .fc`): chips, «Rechazados» only when there is one. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
        {serviceSegmentsOf(props.counts).map((one) => <FilterChip key={one.key} testID={`filtro-servicio-${one.key}`} label={one.label} count={one.count} on={props.filter === one.key} onPress={() => props.onFilter(one.key)} />)}
      </ScrollView>
    </View>
  );
}

const MENU_ICONS: Record<ClientChannelMenuKey, LucideIcon> = { link: Link2, access: ShieldCheck, drive: FolderOpen };

/**
 * One ⋮ beside «Buscar servicio» (José 28/11: «Enlace del cliente» and «Accesos del canal» were two big
 * blocks): the client's link, the channel's accesses (space admins) and its Drive, in a small sheet.
 */
function ChannelMenu(props: { client: SpaceClient; links?: ChannelLinks; seesDrive: boolean; target: ServiceAskTarget | null; members: ReadonlyMap<string, string>; me: string }) {
  const colors = useColores();
  const { links } = props;
  const access = useClientAccess(props.target);
  const [open, setOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const driveUrl = props.client.drive_url;
  const items = clientChannelMenuOf({ link: Boolean(links?.can('client')), accessRestricted: access.list ? access.list.restricted.length : null, drive: props.seesDrive && Boolean(driveUrl) });
  const pick = (key: ClientChannelMenuKey) => {
    setOpen(false);
    if (key === 'link') links?.open({ kind: 'client', clientId: props.client.id });
    else if (key === 'access') setAccessOpen(true);
    else if (driveUrl) void Linking.openURL(driveUrl);
  };
  if (!items.length) return null;
  return (
    <>
      <Pressable testID="menu-canal-cliente" accessibilityLabel="Opciones del cliente" onPress={() => setOpen(true)} className="h-11 w-11 items-center justify-center rounded-full bg-surface">
        <MoreVertical size={20} color={colors['on-surface']} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} testID="menu-canal-cliente-hoja" className="px-4 pt-2">
        {items.map((item) => {
          const Icon = MENU_ICONS[item.key];
          return (
            <Pressable key={item.key} testID={MENU_TEST_IDS[item.key]} onPress={() => pick(item.key)} className="min-h-[56px] flex-row items-center gap-3 border-b border-outline/10 py-2">
              <Icon size={20} color={colors.primary} />
              <View className="min-w-0 flex-1">
                <Text className="text-[16px] font-semibold text-on-surface">{item.label}</Text>
                {item.hint ? <Text className="text-[12px] text-on-surface-variant">{item.hint}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </Sheet>
      <ClientAccessScreens access={access} members={props.members} me={props.me} open={accessOpen} onClose={() => setAccessOpen(false)} />
    </>
  );
}

/** The ids the blocks had before they moved into the menu: the E2E keeps them. */
const MENU_TEST_IDS: Record<ClientChannelMenuKey, string> = { link: 'enlace-cliente', access: 'accesos-del-canal', drive: 'drive-cliente' };

/**
 * «Servicios» (José 19/11, design cc-01): the client's link and Drive, the search with «Abiertos ·
 * Completados · Todos» and a card per service; on a phone the open tasks go first. The service opens
 * under the channel's tabs (tablet) or over the whole screen (phone).
 */
export function ClientServices(props: { /** The channel hides its chrome while a service is open on a phone. */ onServiceOpen?: (open: boolean) => void; client: SpaceClient; records: ClientRecord[] | null; target: ServiceAskTarget | null; members: ReadonlyMap<string, string>; me: string; links?: ChannelLinks; /** The message of the order's card that sent here. */ focusSeq?: number | null; onFocused?: () => void; /** A card's `open: { route: 'service' }` (agentes, 20/11): the service to open directly, no order lookup. */ focusServiceId?: string | null; /** With it, an «INFORME» card's report opens on Informes (José 25/11). */ focusReportId?: string | null; onServiceFocused?: () => void; compact?: boolean }) {
  const { links } = props;
  const clientId = props.client.id;
  const [opened, setOpened] = useState<SpaceClientService | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ServiceFilter>('all');
  const [startReportId, setStartReportId] = useState<string | undefined>();
  const close = useCallback(() => { setOpened(null); setStartReportId(undefined); }, []);
  const [startOrderId, setStartOrderId] = useState<string | undefined>(); // gates-allow: duplicate (React state twin of the web ClientServices; shared has no React, the logic lives in orderFocusOf)
  const { focusSeq, records, onFocused, focusServiceId, focusReportId, onServiceFocused } = props;
  const clientServices = props.client.services;
  // The records say which order the card was: until they arrive, this waits.
  useEffect(() => {
    if (focusSeq === null || focusSeq === undefined || !records) return;
    const focus = orderFocusOf(clientServices, records, focusSeq);
    if (focus) { setStartOrderId(focus.orderId); setOpened(focus.service); } // gates-allow: duplicate (React state twin of the web ClientServices; shared has no React, the logic lives in orderFocusOf)
    onFocused?.();
  }, [focusSeq, records, clientServices, onFocused]);
  // A direct service id needs no records: it opens as soon as the client's own list has it.
  useEffect(() => {
    if (!focusServiceId) return;
    const service = clientServices.find((one) => one.id === focusServiceId);
    if (service) { setStartReportId(focusReportId ?? undefined); setOpened(service); }
    onServiceFocused?.();
  }, [focusServiceId, focusReportId, clientServices, onServiceFocused]);
  // With signal, the open services' details and every report type stay on the phone for the next site without it (José 26/11).
  const { target } = props;
  const chatId = props.client.chat_id;
  const seesMoney = Boolean(props.client.access?.money);
  useEffect(() => {
    if (!target) return undefined;
    const idle = requestIdleCallback(() => {
      void prefetchServiceDetails(target, clientServices).then(() => {
        const open = clientServices.find((service) => service.status === 'pending' || service.status === 'in_progress');
        if (open) void prepareReportTypes({ ...target, chatId, serviceId: open.id }, seesMoney);
      });
    });
    return () => cancelIdleCallback(idle);
  }, [target, clientServices, chatId, seesMoney]);
  const showsDetail = Boolean(opened && props.target);
  const { onServiceOpen } = props;
  useEffect(() => {
    onServiceOpen?.(showsDetail); // gates-allow: duplicate (React state twin of the web ClientServices; shared has no React, the logic lives in orderFocusOf)
    return () => onServiceOpen?.(false);
  }, [showsDetail, onServiceOpen]);
  const { services, counts } = filterServices(props.client.services, { query, filter });
  const sees = serviceAccessOf(props.client.access);
  if (opened && props.target) return <ServiceDetailView key={`${opened.id}:${startReportId ?? ''}`} people={[...props.members.values()]} target={props.target} chatId={props.client.chat_id} clientName={props.client.name} compact={props.compact ?? true} service={opened} seesMoney={Boolean(props.client.access?.money)} admin={Boolean(props.client.access?.admin)} seesDrive={sees.drive} driveOnly={!sees.detail} onBack={close} links={links} startOrderId={startOrderId} startReportId={startReportId} />;
  const total = props.client.services.length;
  const menu = <ChannelMenu client={props.client} links={links} seesDrive={sees.drive} target={props.target} members={props.members} me={props.me} />;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" testID="servicios-cliente" contentContainerStyle={TAB_BODY}>
      {total > 1 ? <ServiceFilters query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} counts={counts} menu={menu} /> : <View className="flex-row justify-end">{menu}</View>}
      {total === 0 ? <Text className="pt-10 text-center text-[14px] text-on-surface-variant">Este cliente todavía no tiene servicios.</Text> : null}
      {total > 0 && services.length === 0 ? <Text className="pt-6 text-center text-[14px] text-on-surface-variant">Ningún servicio con ese filtro.</Text> : null}
      {/* One UI on a phone: one card of rows (prototype `clientTab('servicios')`); a tablet keeps its cards with columns. */}
      {services.length ? (
        <View testID="lista-servicios" className={(props.compact ?? true) ? TAB_CARD : 'gap-3'}>
          {services.map((service, index) => (
            <ServiceCard key={service.id} index={index} service={service} canOpen={Boolean(props.target)} onOpen={() => setOpened(service)} onShare={links?.can('service') ? () => links.open({ kind: 'service', clientId, serviceId: service.id }) : undefined} />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}
