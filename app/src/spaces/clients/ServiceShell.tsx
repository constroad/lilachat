import { useRef, useState, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowLeft, ChevronLeft, ExternalLink, Link2, MoreVertical } from 'lucide-react-native';
import { CLIENT_SERVICE_STATUS_LABELS, serviceHeadLine, serviceSlimLine, type ServiceTabItem, type ServiceTabKey, type SpaceClientService } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { FilterChip, StatePill } from './ClientTabParts';
import { STATUS_TONE } from './tones';

/** How much of the previous tab stays visible when one scrolls into view. */
const TAB_SCROLL_MARGIN = 24;

/** The service's state (One UI `.st`, José 15/12): a pill (not on a phone: José 20/11). */
const StatusChip = ({ service }: { service: SpaceClientService }) => <StatePill testID="servicio-estado" label={CLIENT_SERVICE_STATUS_LABELS[service.status]} className={STATUS_TONE[service.status]} />;

type HeadProps = { service: SpaceClientService; clientName?: string; onBack: () => void; onShare?: () => void; portalUrl?: string };

/** «⋯» of the head: what the service has outside Lilachat. Without it, no button. */
function MoreButton(props: { portalUrl?: string }) {
  const colors = useColores();
  const [open, setOpen] = useState(false);
  const { portalUrl } = props;
  if (!portalUrl) return null;
  return (
    <View>
      <Pressable testID="servicio-mas" accessibilityLabel="Más opciones" onPress={() => setOpen(!open)} className="h-11 w-11 items-center justify-center rounded-full"><MoreVertical size={18} color={colors['on-surface']} /></Pressable>
      {open ? (
        <View className="absolute right-0 top-12 z-30 w-56 rounded-xl border border-outline/15 bg-surface p-1.5" style={{ elevation: 6 }}>
          <Pressable testID="abrir-servicio-portal" onPress={() => { setOpen(false); void Linking.openURL(portalUrl); }} className="min-h-[44px] flex-row items-center gap-2 rounded-lg px-3">
            <ExternalLink size={16} color={colors['on-surface']} />
            <Text className="text-[14px] font-semibold text-on-surface">Abrir en el Portal</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const LinkButton = (props: { onShare?: () => void }) => {
  const colors = useColores();
  if (!props.onShare) return null;
  return <Pressable testID="enlace-servicio" accessibilityLabel="Enlace del servicio" onPress={props.onShare} className="h-11 w-11 items-center justify-center rounded-full"><Link2 size={18} color={colors['on-surface']} /></Pressable>;
};

/**
 * The map's head (José 20/11, design mapa-v2): ONE row so the map takes the rest. On a phone the
 * name with «client · progress» under it; on a tablet «‹ Servicios», the name, its state and line.
 * Link and «⋯» on the right, as in the other sections.
 */
function SlimHead(props: HeadProps & { compact: boolean }) {
  const colors = useColores();
  const line = props.compact ? serviceSlimLine(props.service, props.clientName) : serviceHeadLine(props.service);
  return (
    <View testID="cabecera-servicio-mapa" className="flex-row items-center gap-2 px-3 pt-1.5">
      {props.compact
        ? <Pressable testID="volver-a-servicios" accessibilityLabel="Volver a Servicios" onPress={props.onBack} className="h-11 w-11 items-center justify-center rounded-full"><ArrowLeft size={20} color={colors['on-surface']} /></Pressable>
        : <Pressable testID="volver-a-servicios" onPress={props.onBack} className="min-h-[44px] flex-row items-center gap-1 pr-2"><ChevronLeft size={16} color={colors.primary} /><Text className="text-[14px] font-semibold text-primary">Servicios</Text></Pressable>}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          {/* José 20/11 «otra vez el nombre de la obra en una sola línea»: 2 líneas, no 1. */}
          <Text testID="servicio-nombre" className="shrink text-[15px] font-extrabold text-on-surface" numberOfLines={2}>{props.service.name}</Text>
          {/* José 20/11: no state pill on the phone head; the panel's «Avance de la obra» has it. */}
          {props.compact ? null : <StatusChip service={props.service} />}
        </View>
        {line ? <Text testID="servicio-linea" className="text-[12px] text-on-surface-variant" numberOfLines={1}>{line}</Text> : null}
      </View>
      <LinkButton onShare={props.onShare} />
      <MoreButton portalUrl={props.portalUrl} />
    </View>
  );
}

/**
 * The service's sections as chips (One UI `.filters .fc`, José 15/12; was the underlined bar of
 * cc-02): the one touched scrolls whole into view; the section's actions at its right.
 */
function TabBar(props: { tabs: ServiceTabItem[]; tab: ServiceTabKey; onTab: (tab: ServiceTabKey) => void; actions?: ReactNode; /** Closer under the map's one-row head. */ dense?: boolean }) {
  const strip = useRef<ScrollView>(null);
  const starts = useRef<Partial<Record<ServiceTabKey, number>>>({});
  const pick = (key: ServiceTabKey) => {
    props.onTab(key);
    strip.current?.scrollTo({ x: Math.max(0, (starts.current[key] ?? 0) - TAB_SCROLL_MARGIN), animated: true });
  };
  return (
    <View className={`${props.dense ? 'mt-1.5' : 'mt-2'} flex-row items-center pb-2 pr-3`}>
      <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" className="flex-1" contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
        {props.tabs.map((one) => {
          const open = one.key === props.tab;
          return (
            <FilterChip key={one.key} testID={`pestana-detalle-${one.key}`} role="tab" label={one.label} count={one.count} on={open} onPress={() => pick(one.key)} onLayout={(event) => (starts.current[one.key] = event.nativeEvent.layout.x)} />
          );
        })}
      </ScrollView>
      {props.actions ? <View testID="acciones-seccion" className="flex-row items-center gap-2 py-1">{props.actions}</View> : null}
    </View>
  );
}

export type ServiceShellProps = HeadProps & { compact: boolean; /** The map open: its one-row head (José 20/11, design mapa-v2). */ slim?: boolean; tabs: ServiceTabItem[]; tab: ServiceTabKey; onTab: (tab: ServiceTabKey) => void; /** The open section's buttons, at the right of the bar («Crear informe»). */ actions?: ReactNode; children: ReactNode };

/**
 * An open service, the same in its four sections (José 19/11, designs cc-02…cc-05): the head and
 * ONE underlined bar Pedidos · Informes · Mapa · Drive. No crumbs: «‹ Servicios» on a tablet, the
 * back arrow on a phone (and Android's BACK).
 */
export function ServiceShell(props: ServiceShellProps) {
  return (
    <View testID="detalle-servicio" className="flex-1 bg-fondo-chat">
      <View testID="cabecera-servicio" className="z-20 bg-background">
        {/* One row in every tab, phone and tablet (José 20/11: «sigo viendo duplicado el nombre del cliente»). */}
        <SlimHead {...props} />
        <TabBar tabs={props.tabs} tab={props.tab} onTab={props.onTab} actions={props.actions} dense />
      </View>
      {props.children}
    </View>
  );
}
