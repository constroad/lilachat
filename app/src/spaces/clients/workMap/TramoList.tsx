import { Pressable, Text, View } from 'react-native';
import { ArrowLeft, ArrowRight, ChevronRight, Pencil } from 'lucide-react-native';
import { metersLabel, stationLabel, tramoRecordLabel, type TramoRow } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';
import { MONO_FONT } from '../../../ui/monoFont';

/** A whole tramo reads in the online green, like the prototype's «100 %». */
const DONE_PERCENT = 100;
const percentTone = (percent: number) => (percent >= DONE_PERCENT ? 'text-en-linea' : 'text-on-surface');

/** The row's icon: the start's circle, a line and the end's square, as the map draws them (pm-04). */
function EndsIcon() {
  return (
    <View className="flex-row items-center" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View className="h-3 w-3 rounded-full border-2 border-on-surface-variant" />
      <View className="h-0.5 w-3 bg-on-surface-variant" />
      <View className="h-3 w-3 border-2 border-on-surface-variant" />
    </View>
  );
}

function TramoRowView(props: { row: TramoRow; onPick: (streetId: string) => void }) {
  const colors = useColores();
  const { row } = props;
  return (
    <Pressable testID={`capa-calle-${row.streetId}`} accessibilityRole="button" accessibilityLabel={`${row.title}, ${row.line}, ${row.percentText}`} onPress={() => props.onPick(row.streetId)} className="min-h-[60px] flex-row items-center gap-3 border-t border-outline/15 py-2">
      <EndsIcon />
      <View className="min-w-0 flex-1">
        <Text className="text-[16px] font-bold text-on-surface" numberOfLines={1}>{row.title}</Text>
        <Text testID={`tramo-progresivas-${row.span.number}`} className="text-[13px] text-on-surface-variant" style={{ fontFamily: MONO_FONT }} numberOfLines={1}>{row.line}</Text>
      </View>
      <Text className={`text-[16px] font-extrabold ${percentTone(row.percent)}`}>{row.percentText}</Text>
      <ChevronRight size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
}

/** «Tramos · 2»: each street of the layer with where it starts and ends; tapping one picks it on the map (pm-04). */
export function TramoRows(props: { rows: TramoRow[]; onPick: (streetId: string) => void }) {
  return (
    <View testID="capa-tramos">
      <Text className="pb-1 text-[13px] font-bold text-on-surface-variant">{`Tramos · ${props.rows.length}`}</Text>
      {props.rows.map((row) => <TramoRowView key={row.streetId} row={row} onPick={props.onPick} />)}
    </View>
  );
}

function EndsCard({ row }: { row: TramoRow }) {
  const colors = useColores();
  const end = (label: string, station: string, align: 'left' | 'right') => (
    <View className={align === 'left' ? 'items-start' : 'items-end'}>
      <Text className="text-[13px] text-on-surface-variant">{label}</Text>
      <Text className="text-[24px] font-extrabold text-on-surface" style={{ fontFamily: MONO_FONT }}>{station}</Text>
    </View>
  );
  return (
    <View testID="tramo-inicio-fin" className="flex-row items-center justify-between rounded-[20px] bg-surface-variant px-4 py-3">
      {end('Inicio', stationLabel(row.span.fromM), 'left')}
      <ArrowRight size={20} color={colors['on-surface-variant']} />
      {end('Fin', stationLabel(row.span.toM), 'right')}
    </View>
  );
}

type DetailProps = { row: TramoRow; others: TramoRow[]; color: string; onBack: () => void; onPick: (streetId: string) => void; onRecord?: (row: TramoRow) => void };

/** The picked tramo (pm-05): back, its name and percent, «Inicio → Fin», its length and progress, the others, and its action. */
export function TramoDetail(props: DetailProps) {
  const colors = useColores();
  const { row } = props;
  return (
    <View testID="tramo-elegido" className="gap-3">
      <View className="flex-row items-center gap-3">
        <Pressable testID="tramo-volver" accessibilityRole="button" accessibilityLabel="Volver a los tramos" onPress={props.onBack} className="h-12 w-12 items-center justify-center rounded-full bg-surface-variant">
          <ArrowLeft size={22} color={colors['on-surface']} />
        </Pressable>
        <Text accessibilityRole="header" className="min-w-0 flex-1 text-[24px] font-extrabold text-on-surface" numberOfLines={1}>{row.title}</Text>
        <Text className={`text-[24px] font-extrabold ${percentTone(row.percent)}`}>{row.percentText}</Text>
      </View>
      <EndsCard row={row} />
      <View className="flex-row justify-between gap-3">
        <View><Text className="text-[13px] text-on-surface-variant">Largo</Text><Text className="text-[16px] font-bold text-on-surface">{metersLabel(row.span.lengthM)}</Text></View>
        <View className="min-w-0 flex-shrink items-end"><Text className="text-[13px] text-on-surface-variant">Avance</Text><Text className="text-right text-[16px] font-bold text-on-surface">{row.amount}</Text></View>
      </View>
      <View className="h-2 overflow-hidden rounded-full bg-surface-variant">
        <View className="h-full rounded-full" style={{ width: `${Math.min(DONE_PERCENT, row.percent)}%`, backgroundColor: props.color }} />
      </View>
      {props.others.map((other) => (
        <Pressable key={other.streetId} testID={`tramo-otro-${other.span.number}`} accessibilityRole="button" onPress={() => props.onPick(other.streetId)} className="min-h-[48px] flex-row items-center gap-2 border-t border-outline/15">
          <Text className="min-w-0 flex-1 text-[14px] text-on-surface-variant" numberOfLines={1}>{`${other.title} · ${other.line}`}</Text>
          <ChevronRight size={18} color={colors['on-surface-variant']} />
        </Pressable>
      ))}
      {props.onRecord ? (
        <Pressable testID="tramo-registrar" accessibilityRole="button" onPress={() => props.onRecord?.(row)} className="min-h-[56px] flex-row items-center justify-center gap-3 rounded-2xl bg-primary px-5">
          <Pencil size={20} color={colors['on-primary']} />
          <Text numberOfLines={1} className="flex-shrink text-[16px] font-bold text-on-primary">{tramoRecordLabel(row)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
