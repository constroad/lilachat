import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, Pencil } from 'lucide-react-native';
import { LAYER_LEGEND, layerBarOf, layerStreetsToggle, type LayerLatest, type LayerStreetSummary, type LayerSummary, type TramoRow } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { TramoDetail, TramoRows } from './TramoList';

/** What is done, solid from the left (design ma01; José 28/11: nothing waits for approval). */
function LayerBar(props: { row: Pick<LayerStreetSummary, 'donePct' | 'pendingPct'>; color: string; tall?: boolean }) {
  const bar = layerBarOf(props.row);
  return (
    <View className={`overflow-hidden rounded-full bg-surface-variant ${props.tall ? 'h-3' : 'h-2'}`}>
      <View className="absolute inset-y-0 left-0" style={{ width: bar.done, backgroundColor: props.color }} />
    </View>
  );
}

function StreetRow(props: { row: LayerStreetSummary; color: string }) {
  const { row } = props;
  return (
    <View testID={`capa-calle-${row.streetId}`} className="gap-2 rounded-2xl bg-surface-variant/60 px-4 py-3">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text className="text-[16px] font-semibold text-on-surface">{row.name}</Text>
        <Text className="font-mono text-[14px] text-on-surface-variant">{row.amount}  <Text className="font-bold text-on-surface">{row.percentText}</Text></Text>
      </View>
      <LayerBar row={row} color={props.color} />
    </View>
  );
}

function Latest(props: { latest: LayerLatest }) {
  return (
    <View testID="capa-ultimo">
      <Text className="text-[14px] text-on-surface-variant">{props.latest.text}</Text>
    </View>
  );
}

/** «Hecho» in the layer's colour, «Pendiente de ejecución» in the map's orange, no dashes (José 28/11). */
function Legend(props: { color: string }) {
  return (
    <View testID="capa-leyenda" className="flex-row items-center gap-2">
      <View className="h-1.5 w-5 rounded-full border border-on-surface/40" style={{ backgroundColor: props.color }} />
      <Text className="text-[13px] text-on-surface-variant">{`${LAYER_LEGEND.done}  ·`}</Text>
      <View className="h-1.5 w-5 rounded-full border border-on-surface/40" style={{ backgroundColor: LAYER_LEGEND.plannedColor }} />
      <Text className="text-[13px] text-on-surface-variant">{LAYER_LEGEND.planned}</Text>
    </View>
  );
}

/** The layer's streets as tramos with where they start and end (José 26/12, pm-04), and the one picked (pm-05). */
export type SheetTramos = { rows: TramoRow[]; picked: TramoRow | null; onPick: (streetId: string) => void; onBack: () => void; onRecord?: (row: TramoRow) => void };
type SheetProps = { summary: LayerSummary; latest: LayerLatest | null; badge?: ReactNode; onRecord?: () => void; /** The phone's peek (José 28/11): figure, bar and the action; the streets on demand. */ expanded?: boolean; onExpand?: () => void; tramos?: SheetTramos; /** The works' carousel (José 30/12): in place of the one layer's figure. */ carousel?: ReactNode; /** «Recorrer obra» and «Registrar avance» (José 30/12): in place of the one button. */ actions?: ReactNode };

/** The one layer's kicker, figure and bar (design ma01), where there is no carousel. */
function LayerFigure(props: { summary: LayerSummary; expanded: boolean; badge?: ReactNode }) {
  const { summary, expanded } = props;
  return (
    <>
      <View className="flex-row items-center justify-between gap-2">
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[12px] font-bold uppercase tracking-[1.5px] text-on-surface-variant">{summary.kicker}</Text>
        {expanded ? props.badge : null}
      </View>
      <View testID="mapa-avance" className="gap-2">
        <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
          <Text className={`${expanded ? 'text-[22px]' : 'text-[18px]'} font-extrabold text-on-surface`}>{summary.headline}</Text>
          {summary.streets.length ? <Text className={`${expanded ? 'text-[30px]' : 'text-[22px]'} font-extrabold text-on-surface`}>{summary.percentText}</Text> : null}
        </View>
        <LayerBar row={summary} color={summary.color} tall={expanded} />
      </View>
    </>
  );
}

/** One row per street: as tramos with their stations when the map has them, with their bars otherwise. */
function StreetList(props: { summary: LayerSummary; tramos?: SheetTramos }) {
  const { summary, tramos } = props;
  if (tramos?.rows.length) return <TramoRows rows={tramos.rows} onPick={tramos.onPick} />;
  return <View className="gap-2">{summary.streets.map((row) => <StreetRow key={row.streetId} row={row} color={summary.color} />)}</View>;
}

/** «Ver 4 calles» / «Ocultar calles»: the peek grows to the rows. */
function StreetsToggle(props: { count: number; expanded: boolean; onPress: () => void }) {
  const colors = useColores();
  const Icon = props.expanded ? ChevronUp : ChevronDown;
  return (
    <Pressable testID="capa-ver-calles" accessibilityRole="button" accessibilityState={{ expanded: props.expanded }} onPress={props.onPress} className="h-10 flex-row items-center gap-1 self-start">
      <Text className="text-[14px] font-semibold text-primary">{layerStreetsToggle(props.count, props.expanded)}</Text>
      <Icon size={16} color={colors.primary} />
    </Pressable>
  );
}

/**
 * The sheet of the active layer (design ma01, José 28/11): its figure, one row per street with its
 * bar, the legend, the latest progress and ONE «Registrar avance de <capa>». On a phone it opens as
 * a peek and grows to the streets.
 */
export function LayerSheet(props: SheetProps) {
  const { summary, tramos } = props;
  const expanded = props.expanded ?? true;
  if (expanded && tramos?.picked) {
    const others = tramos.rows.filter((row) => row.streetId !== tramos.picked?.streetId);
    return <TramoDetail row={tramos.picked} others={others} color={summary.color} onBack={tramos.onBack} onPick={tramos.onPick} onRecord={tramos.onRecord} />;
  }
  return (
    <View testID="mapa-capa-hoja" className={expanded ? 'gap-3' : 'gap-2'}>
      {props.carousel ? <>{expanded && props.badge ? <View className="flex-row justify-end">{props.badge}</View> : null}{props.carousel}</> : <LayerFigure summary={summary} expanded={expanded} badge={props.badge} />}
      {expanded && summary.widthNote ? <Text testID="capa-sin-ancho" className="text-[12px] text-on-surface-variant">{summary.widthNote}</Text> : null}
      {expanded && props.onExpand && summary.streets.length ? <StreetsToggle count={summary.streets.length} expanded onPress={props.onExpand} /> : null}
      {expanded && summary.streets.length ? <StreetList summary={summary} tramos={tramos} /> : null}
      {expanded ? <Legend color={summary.color} /> : null}
      {expanded && props.latest ? <Latest latest={props.latest} /> : null}
      {props.actions ?? (props.onRecord ? <RecordLayerButton label={summary.recordLabel} onPress={props.onRecord} /> : null)}
    </View>
  );
}

/** «Registrar avance de <capa>»: the sheet's ONE action (52 dp, primary); alone when the sheet is folded. */
export function RecordLayerButton(props: { label: string; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="capa-registrar" accessibilityRole="button" onPress={props.onPress} className="h-[52px] flex-row items-center justify-center gap-3 rounded-2xl bg-primary px-5">
      <Pencil size={20} color={colors['on-primary']} />
      <Text numberOfLines={1} className="flex-shrink text-[16px] font-bold text-on-primary">{props.label}</Text>
    </Pressable>
  );
}
