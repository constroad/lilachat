import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useReducedMotion, withDelay, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';
import { Box, ChevronRight, Clock, FileText, ReceiptText, Ruler, Truck, type LucideIcon } from 'lucide-react-native';
import { detailEmptyText, detailRows, dispatchThumbSlotsFor, dispatchThumbs, orderCardsOf, ordersTotalOf, orphanDispatchesOf, reportGroups, RECORD_MOTION, recordRowDelay, SHELL_WIDE_MIN_PX, type DetailRow, type DetailTabKey, type OrderCard, type OrderProgress, type OrderSummary, type PaperPresence, type ServiceDetail, type ViewableFile } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { FileThumb } from './FileThumb';
import { DETAIL_TONE } from './tones';
import { useAvailableWidth } from '../../ui/availableWidth';
import { MONO_FONT } from '../../ui/monoFont';

type OpenFile = (file: ViewableFile, siblings?: readonly ViewableFile[]) => void;
const KICKER = 'text-[11px] font-bold uppercase tracking-[1.5px] text-on-surface-variant';
const CARD = 'overflow-hidden rounded-2xl border border-outline/15 bg-surface';

const Chip = ({ row }: { row: DetailRow }) => <Text className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${DETAIL_TONE[row.status.tone]}`}>{row.status.label}</Text>;

/** A report or a dispatch row: it opens its sheet; the file opens in Lilachat's viewer (José 30/10). */
function RowView({ row, icon, onOpen, onOpenFile }: { row: DetailRow; icon?: boolean; onOpen: (id: string) => void; onOpenFile: OpenFile }) {
  const colors = useColores();
  const file = row.file;
  return (
    <Pressable testID={`fila-${row.id}`} onPress={() => onOpen(row.id)} className="min-h-[64px] flex-row items-center gap-3 border-b border-outline/10 px-3 py-2.5">
      {icon ? <View className="h-10 w-10 items-center justify-center rounded-xl bg-primary/10"><FileText size={18} color={colors.primary} /></View> : null}
      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-semibold text-on-surface" numberOfLines={1}>{row.title}</Text>
        {row.line ? <Text className="mt-0.5 text-[12px] text-on-surface-variant" numberOfLines={1}>{row.line}</Text> : null}
      </View>
      <Chip row={row} />
      {file ? (
        <Pressable testID={`archivo-${row.id}`} onPress={() => onOpenFile({ url: file.url, name: `${row.title} · ${file.label}` })} className="min-h-[40px] flex-row items-center gap-1 rounded-lg border border-outline/20 px-2.5">
          <FileText size={14} color={colors['on-surface']} />
          <Text className="text-[12px] font-semibold text-on-surface">{file.label}</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/** The reports under a header per day (José 31/10), as cards (design cc-03). */
function ReportDays({ detail, onOpen, onOpenFile }: { detail: ServiceDetail; onOpen: (id: string) => void; onOpenFile: OpenFile }) {
  return (
    <View className="gap-4">
      {reportGroups(detail).map((group) => (
        <View key={group.title} testID={`dia-informes-${group.title}`}>
          <View className="mb-2 flex-row justify-between px-1">
            <Text className={KICKER}>{group.title}</Text>
            <Text className="text-[12px] text-on-surface-variant">{group.rows.length === 1 ? '1 informe' : `${group.rows.length} informes`}</Text>
          </View>
          <View className={CARD}>{group.rows.map((row) => <RowView key={row.id} row={row} icon onOpen={onOpen} onOpenFile={onOpenFile} />)}</View>
        </View>
      ))}
    </View>
  );
}

const THUMB_DP = 44;

/**
 * A dispatch's thumbs (José 20/11: the APK showed none): what fits the window, a «+K» tile for the
 * rest, and any of them opens the viewer with ALL its photos and videos. Same `FileThumb` as its sheet.
 */
function DispatchThumbs({ dispatch, onOpenFile }: { dispatch: OrderCard['dispatches'][number]; onOpenFile: OpenFile }) {
  const width = useAvailableWidth();
  const { media } = dispatch;
  const { shown, more } = dispatchThumbs(media, dispatchThumbSlotsFor(width));
  const firstHidden = media[shown.length];
  return (
    <>
      {shown.map((one, index) => (
        <Pressable key={one.url} testID={`despacho-foto-${index}`} accessibilityLabel={`Ver ${one.name}`} onPress={() => onOpenFile(one, media)}>
          <FileThumb file={one} size={THUMB_DP} />
        </Pressable>
      ))}
      {more && firstHidden ? (
        <Pressable testID={`despacho-mas-${dispatch.id}`} accessibilityLabel={`Ver ${more} más`} onPress={() => onOpenFile(firstHidden, media)} style={{ width: THUMB_DP, height: THUMB_DP }} className="items-center justify-center rounded-lg bg-primary/10">
          <Text className="text-[13px] font-bold text-primary">{`+${more}`}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

const PAPERS: { key: keyof PaperPresence; label: string; Icon: LucideIcon }[] = [
  { key: 'vale', label: 'Vale de despacho', Icon: ReceiptText },
  { key: 'guia', label: 'Guía de remisión', Icon: Truck },
  { key: 'cubicaje', label: 'Certificado de cubicaje', Icon: Box },
];
const ROW_CURVE = Easing.bezier(...RECORD_MOTION.curve);
/** Wide (a tablet, a turned phone): HORA · UNIDAD · VOLUMEN · FOTOS Y VIDEOS · PAPELES (prototype Planta). */
const WIDE_COLUMNS = { hour: 64, plate: 140, volume: 84 };

/** A row rises 10 dp after the one before (prototype `.unit`); past the first ones it is simply there. */
function rowEntering(delay: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    const timing = { duration: RECORD_MOTION.riseMs, easing: ROW_CURVE };
    return {
      initialValues: { opacity: 0, transform: [{ translateY: RECORD_MOTION.risePx }] },
      animations: { opacity: withDelay(delay, withTiming(1, timing)), transform: [{ translateY: withDelay(delay, withTiming(0, timing)) }] },
    };
  };
}

/** Which of the vale, guide and certificate the unit has: filled when there, dimmed when missing. */
function PaperDots({ id, papers }: { id: string; papers: PaperPresence }) {
  const colors = useColores();
  return (
    <View testID={`papeles-${id}`} className="flex-row gap-1">
      {PAPERS.map(({ key, label, Icon }) => (
        <View key={key} accessibilityLabel={papers[key] ? label : `${label} · falta`} className={`h-6 w-6 items-center justify-center rounded-full ${papers[key] ? 'bg-primary/10' : 'bg-surface-variant opacity-55'}`}>
          <Icon size={13} strokeWidth={papers[key] ? 2.6 : 2} color={papers[key] ? colors.primary : colors['on-surface-variant']} />
        </View>
      ))}
    </View>
  );
}

const PlateChip = ({ title }: { title: string }) => <Text className="overflow-hidden rounded-lg bg-surface-variant px-2 py-0.5 text-[13px] font-bold text-on-surface" style={{ fontFamily: MONO_FONT }} numberOfLines={1}>{title}</Text>;

function DispatchHeader() {
  return (
    <View className="flex-row items-center gap-3 border-t border-outline/10 bg-surface-variant/40 px-4 py-2">
      <Text className={KICKER} style={{ width: WIDE_COLUMNS.hour }}>Hora</Text>
      <Text className={KICKER} style={{ width: WIDE_COLUMNS.plate }}>Unidad</Text>
      <Text className={KICKER} style={{ width: WIDE_COLUMNS.volume }}>Volumen</Text>
      <Text className={`flex-1 ${KICKER}`}>Fotos y videos</Text>
      <Text className={KICKER}>Papeles</Text>
      <View className="w-5" />
    </View>
  );
}

/**
 * A dispatch as a thin row (José 20/11, ped-v2; prototype Planta 23/12). Upright phone: the hour, then plate · m³ ·
 * the three papers with the thumbs under them, the chevron at the right; wide: one line with its columns. Tapping the
 * row opens its sheet; a thumb opens the viewer.
 */
function DispatchRow({ dispatch, index, wide, onOpen, onOpenFile }: { dispatch: OrderCard['dispatches'][number]; index: number; wide: boolean; onOpen: (id: string) => void; onOpenFile: OpenFile }) {
  const colors = useColores();
  const reduced = useReducedMotion();
  const delay = recordRowDelay(index);
  const thumbs = dispatch.media.length ? <View className="flex-row gap-1.5"><DispatchThumbs dispatch={dispatch} onOpenFile={onOpenFile} /></View> : null;
  const hour = <Text className="text-[15px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{dispatch.hour ?? '—'}</Text>;
  const chevron = <ChevronRight size={20} color={colors['on-surface-variant']} />;
  return (
    <Animated.View entering={reduced || delay === null ? undefined : rowEntering(delay)}>
      <Pressable testID={`despacho-${dispatch.id}`} accessibilityLabel={`Abrir despacho ${dispatch.title}`} onPress={() => onOpen(dispatch.id)} android_ripple={{ color: colors.outline }} className="min-h-[56px] flex-row items-center gap-3 border-t border-outline/10 px-4 py-3">
        {wide ? (
          <>
            <View style={{ width: WIDE_COLUMNS.hour }}>{hour}</View>
            <View className="flex-row" style={{ width: WIDE_COLUMNS.plate }}><PlateChip title={dispatch.title} /></View>
            <Text className="text-[13px] font-bold text-on-surface" style={{ width: WIDE_COLUMNS.volume }}>{dispatch.quantity ?? '—'}</Text>
            <View className="min-w-0 flex-1">{thumbs ?? <Text className="text-[12px] italic text-on-surface-variant">Sin fotos</Text>}</View>
            <PaperDots id={dispatch.id} papers={dispatch.papers} />
          </>
        ) : (
          <>
            <View className="w-[46px]">{hour}</View>
            <View className="min-w-0 flex-1 gap-1.5">
              <View className="flex-row flex-wrap items-center gap-2">
                <PlateChip title={dispatch.title} />
                {dispatch.quantity ? <Text className="text-[13px] font-bold text-on-surface-variant">{dispatch.quantity}</Text> : null}
                <PaperDots id={dispatch.id} papers={dispatch.papers} />
              </View>
              {thumbs}
            </View>
          </>
        )}
        {chevron}
      </Pressable>
    </Animated.View>
  );
}

/** «5 despachos · 60 / 75 m³ · 18 medios» and the bar of the m³ sent (ped-v2). */
function OrderSummaryView({ id, summary, progress }: { id: string; summary: OrderSummary; progress?: OrderProgress }) {
  const percent = progress?.percent;
  return (
    <View testID={`resumen-${id}`} className="mt-3 border-t border-outline/10 pt-3">
      <View className="flex-row flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <Text className="text-[13px] font-semibold text-on-surface">{summary.dispatches}</Text>
        {summary.sent ? <Text className="text-[13px] font-semibold text-on-surface" style={{ fontFamily: MONO_FONT }}>{summary.sent}</Text> : null}
        {summary.media ? <Text className="text-[13px] font-semibold text-primary">{summary.media}</Text> : null}
      </View>
      {percent !== undefined ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} className="mt-2 h-1.5 overflow-hidden rounded-full bg-background">
          <View className="h-full rounded-full bg-en-linea" style={{ width: `${percent}%` }} />
        </View>
      ) : null}
    </View>
  );
}

/** One order as a card (José 01/11; ped-v2 20/11): its head opens its sheet, its dispatches go by hour. */
function OrderCardView({ card, onOpen, onOpenDispatch, onOpenFile }: { card: OrderCard; onOpen: (id: string) => void; onOpenDispatch: (id: string) => void; onOpenFile: OpenFile }) {
  const colors = useColores();
  const wide = useAvailableWidth() >= SHELL_WIDE_MIN_PX;
  const { order, heading } = card;
  return (
    <View testID={`fila-${order.id}`} className={CARD}>
      <View className="p-4">
        <Pressable onPress={() => onOpen(order.id)} className="flex-row items-start gap-3">
          <View className="min-w-0 flex-1">
            <Text className="text-[15px] font-bold text-on-surface">{heading.title}{heading.detail ? <Text className="font-semibold text-on-surface-variant">{` · ${heading.detail}`}</Text> : null}</Text>
            {card.site ? <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{card.site}</Text> : null}
          </View>
          <Chip row={order} />
        </Pressable>
        {card.summary ? (
          <OrderSummaryView id={order.id} summary={card.summary} progress={card.progress} />
        ) : (
          <View className="mt-3 flex-row items-center gap-2 rounded-xl bg-background px-3 py-3">
            <Clock size={15} color={colors['on-surface-variant']} />
            <Text className="text-[13px] text-on-surface-variant">Sin despachos todavía</Text>
          </View>
        )}
      </View>
      {card.dispatches.length ? (
        <>
          <View className="flex-row justify-between border-t border-outline/10 px-4 pb-1 pt-3">
            <Text className={KICKER}>{`Despachos · ${card.dispatches.length}`}</Text>
            <Text className="text-[12px] text-on-surface-variant">Por hora</Text>
          </View>
          {wide ? <DispatchHeader /> : null}
          {card.dispatches.map((one, index) => <DispatchRow key={one.id} dispatch={one} index={index} wide={wide} onOpen={onOpenDispatch} onOpenFile={onOpenFile} />)}
          {card.dispatches.some((one) => one.cubicage) ? (
            <Pressable onPress={() => onOpen(order.id)} className="min-h-[40px] flex-row items-center gap-1.5 border-t border-outline/10 px-4">
              <Ruler size={15} color={colors.primary} />
              <Text className="text-[13px] font-semibold text-primary">Cubicaje</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
      <Pressable testID={`ver-pedido-${order.id}`} onPress={() => onOpen(order.id)} className="min-h-[40px] flex-row items-center justify-end gap-0.5 border-t border-outline/10 px-4">
        <Text className="text-[13px] font-semibold text-primary">Ver pedido</Text>
        <ChevronRight size={15} color={colors.primary} />
      </Pressable>
    </View>
  );
}

/** Design cc-02 on the app: «Pedidos asociados al servicio (N)» and what was ordered, per unit. */
function OrdersTotalView({ detail }: { detail: ServiceDetail }) {
  const totals = ordersTotalOf(detail.orders);
  if (!totals) return null;
  return (
    <View testID="pedidos-total" className="flex-row flex-wrap items-baseline justify-between gap-x-3">
      <Text className={KICKER}>{`Pedidos asociados al servicio (${totals.count})`}</Text>
      {totals.total ? <Text className="text-[12px] text-on-surface-variant">Total: <Text className="font-semibold text-on-surface">{totals.total}</Text></Text> : null}
    </View>
  );
}

/** Dispatches whose order did not come in the 100 Portal sent (José 01/11). */
function OrphanDispatches({ detail, onOpen, onOpenFile }: { detail: ServiceDetail; onOpen: (id: string) => void; onOpenFile: OpenFile }) {
  const rows = orphanDispatchesOf(detail);
  if (!rows.length) return null;
  return (
    <View testID="despachos-sin-pedido" className={CARD}>
      <Text className={`bg-surface-variant/40 px-3 py-1.5 ${KICKER}`}>Despachos de otros pedidos</Text>
      {rows.map((row) => <RowView key={row.id} row={row} onOpen={onOpen} onOpenFile={onOpenFile} />)}
    </View>
  );
}

/** The open list: orders as cards with their dispatches, reports by day. */
export function ServiceList({ detail, tab, onOpen, onOpenDispatch, onOpenFile }: { detail: ServiceDetail; tab: DetailTabKey; onOpen: (id: string) => void; onOpenDispatch: (id: string) => void; onOpenFile: OpenFile }) {
  if (!detailRows(detail, tab).length) return <Text className={`${CARD} p-4 text-[14px] text-on-surface-variant`}>{detailEmptyText(tab, detail.totals)}</Text>;
  if (tab === 'reports') return <ReportDays detail={detail} onOpen={onOpen} onOpenFile={onOpenFile} />;
  return (
    <>
      <OrdersTotalView detail={detail} />
      {orderCardsOf(detail).map((card) => <OrderCardView key={card.order.id} card={card} onOpen={onOpen} onOpenDispatch={onOpenDispatch} onOpenFile={onOpenFile} />)}
      <OrphanDispatches detail={detail} onOpen={onOpenDispatch} onOpenFile={onOpenFile} />
    </>
  );
}
