import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { ChevronRight, ExternalLink, Link2, ReceiptText } from 'lucide-react-native';
import { CLIENT_SERVICE_STATUS_LABELS, serviceCardFacts, serviceTakesScreen, type ServiceCardFacts, type SpaceClientService } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { RowSeparator, RowTile, Rise, ROW_LINE, ROW_TITLE, StatePill, TAB_ROW } from './ClientTabParts';
import { STATUS_TONE } from './tones';
import { useAvailableWidth } from '../../ui/availableWidth';

const ACCENT: Record<SpaceClientService['status'], string> = { pending: 'border-l-warning', in_progress: 'border-l-primary', completed: 'border-l-en-linea', rejected: 'border-l-error' };
/** What a column says when Portal did not send its figure: never a made-up number. */
const MISSING = '—';
const KICKER = 'text-[10px] font-bold uppercase tracking-[1.4px] text-on-surface-variant';

function StatusPill({ service }: { service: SpaceClientService }) {
  return <Text className={`rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase ${STATUS_TONE[service.status]}`}>{service.stage_label || CLIENT_SERVICE_STATUS_LABELS[service.status]}</Text>;
}

function ProgressBar({ progress }: { progress: number }) {
  return <View className="h-1.5 overflow-hidden rounded-full bg-background"><View className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></View>;
}

function FigureColumn(props: { label: string; value?: number; testID: string }) {
  return (
    <View className="items-center border-l border-outline/15 px-3">
      <Text className={KICKER}>{props.label}</Text>
      <Text testID={props.testID} className="text-[20px] font-extrabold text-on-surface">{props.value === undefined ? MISSING : String(props.value)}</Text>
    </View>
  );
}

/** Design cc-01 on a tablet: one row with the name, the progress and the figures in columns. */
function WideSummary({ service, facts }: { service: SpaceClientService; facts: ServiceCardFacts }) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="min-w-0 flex-[1.6]">
        <Text numberOfLines={1} className="text-[15px] font-bold text-on-surface">{service.name}</Text>
        {facts.startLine ? <Text testID={`inicio-servicio-${service.id}`} className="mt-1 text-[12px] text-on-surface-variant">{facts.startLine}</Text> : null}
      </View>
      <View className="min-w-0 flex-[0.9] gap-1.5">
        <View className="flex-row items-center gap-2"><StatusPill service={service} />{service.progress !== undefined ? <Text className="text-[13px] font-bold text-on-surface">{`${service.progress} %`}</Text> : null}</View>
        {service.progress !== undefined ? <ProgressBar progress={service.progress} /> : null}
      </View>
      <FigureColumn label="Pedidos" value={facts.ordersCount} testID={`pedidos-servicio-${service.id}`} />
      <FigureColumn label="Informes" value={facts.reportsCount} testID={`informes-servicio-${service.id}`} />
      <View className="min-w-0 flex-[1.4] border-l border-outline/15 pl-3">
        <Text className={KICKER}>Último movimiento</Text>
        <Text testID={`movimiento-servicio-${service.id}`} numberOfLines={1} className="text-[14px] text-on-surface">{facts.lastActivity ? `${facts.lastActivity.when} · ${facts.lastActivity.text}` : MISSING}</Text>
      </View>
    </View>
  );
}

/** «5 pedidos · 9 informes · 64 %» (prototype `.t2`), only with what came. */
function FactsLine({ service, facts }: { service: SpaceClientService; facts: ServiceCardFacts }) {
  const parts: { key: string; text: string; testID: string }[] = [
    ...(facts.ordersLabel ? [{ key: 'orders', text: facts.ordersLabel, testID: `pedidos-servicio-${service.id}` }] : []),
    ...(facts.reportsLabel ? [{ key: 'reports', text: facts.reportsLabel, testID: `informes-servicio-${service.id}` }] : []),
    ...(service.progress !== undefined ? [{ key: 'progress', text: `${service.progress} %`, testID: `avance-servicio-${service.id}` }] : []),
  ];
  if (!parts.length) return null;
  return (
    <View className="flex-row flex-wrap items-center">
      {parts.map((part, index) => <Text key={part.key} testID={part.testID} className={ROW_LINE}>{index ? ` · ${part.text}` : part.text}</Text>)}
    </View>
  );
}

/**
 * One UI on a phone (José 15/12, prototype `clientTab('servicios')`): a row of the services' card
 * with the ink tile, the name, «N pedidos · N informes · avance», its start and last movement, the
 * state as a pill and the chevron.
 */
function CompactRow(props: { service: SpaceClientService; facts: ServiceCardFacts; canOpen: boolean; action?: () => void }) {
  const colors = useColores();
  const { service, facts } = props;
  return (
    <Pressable testID={`abrir-servicio-${service.id}`} disabled={!props.action} onPress={props.action} className={TAB_ROW}>
      <RowTile className="bg-on-surface"><ReceiptText size={20} color={colors.surface} /></RowTile>
      <View className="min-w-0 flex-1">
        <Text className={ROW_TITLE} numberOfLines={2}>{service.name}</Text>
        <FactsLine service={service} facts={facts} />
        {/* José 31/10: «la lista de servicios no muestra la fecha». */}
        {facts.startLine ? <Text testID={`inicio-servicio-${service.id}`} className="text-[12px] text-on-surface-variant">{facts.startLine}</Text> : null}
        {facts.lastActivity ? <Text testID={`movimiento-servicio-${service.id}`} numberOfLines={1} className="text-[12px] text-on-surface-variant">{`Último movimiento: ${facts.lastActivity.text} · ${facts.lastActivity.when}`}</Text> : null}
        {props.action && !props.canOpen ? <Text className="text-[13px] font-semibold text-primary">Ver en el Portal</Text> : null}
      </View>
      <StatePill label={service.stage_label || CLIENT_SERVICE_STATUS_LABELS[service.status]} className={STATUS_TONE[service.status]} />
      {props.action ? (props.canOpen ? <ChevronRight size={20} color={colors['on-surface-variant']} /> : <ExternalLink size={18} color={colors.primary} />) : null}
    </Pressable>
  );
}

/**
 * A service of «Servicios» (José 19/11, design cc-01): a row with columns on a tablet, a card on a
 * phone. Tapping it opens the service, or its Portal link without the space. «Enlace del servicio»
 * stays on it (José 31/10).
 */
export function ServiceCard(props: { service: SpaceClientService; canOpen: boolean; onOpen: () => void; onShare?: () => void; /** Its place in the phone's card: the line over it and its rise. */ index?: number }) {
  const colors = useColores();
  const width = useAvailableWidth();
  const { height } = useWindowDimensions();
  const { service } = props;
  const facts = serviceCardFacts(service, new Date());
  const action = props.canOpen ? props.onOpen : service.url ? () => service.url && void Linking.openURL(service.url) : undefined;
  const share = props.onShare ? (
    <Pressable testID={`enlace-servicio-${service.id}`} onPress={props.onShare} className={`${serviceTakesScreen(width, height) ? 'mb-2.5 ml-[72px]' : 'mt-2'} min-h-[34px] flex-row items-center gap-1.5 self-start rounded-[17px] border border-outline/25 px-3`}>
      <Link2 size={15} color={colors.primary} />
      <Text className="text-[13px] font-bold text-primary">Enlace del servicio</Text>
    </Pressable>
  ) : null;
  if (serviceTakesScreen(width, height)) {
    const index = props.index ?? 0;
    return (
      <Rise index={index} testID={`servicio-${service.id}`}>
        {index ? <RowSeparator /> : null}
        <CompactRow service={service} facts={facts} canOpen={props.canOpen} action={action} />
        {share}
      </Rise>
    );
  }
  return (
    <View testID={`servicio-${service.id}`} className={`rounded-2xl border-[1.5px] border-l-4 border-outline/15 bg-surface p-4 ${ACCENT[service.status]}`}>
      <Pressable testID={`abrir-servicio-${service.id}`} disabled={!action} onPress={action}>
        <WideSummary service={service} facts={facts} />
        {action && !props.canOpen ? (
          <View className="mt-3 min-h-[36px] flex-row items-center gap-1.5">
            <Text className="text-[14px] font-semibold text-primary">Ver en el Portal</Text>
            <ExternalLink size={15} color={colors.primary} />
          </View>
        ) : null}
      </Pressable>
      {share}
    </View>
  );
}
