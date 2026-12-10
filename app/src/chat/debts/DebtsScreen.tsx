import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Bell, ChevronDown, ChevronRight, HandCoins, Plus } from 'lucide-react-native';
import { debtDayLabel, debtMoney, debtTotals, limaDayKey, type Debt, type DebtDirection } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { Segmentado, type OpcionSegmentada } from '../../ui/Segmentado';
import { useMargenes } from '../../ui/useMargenes';
import { useColores } from '../../ui/tema';
import { DebtButton, KICKER, TABULAR } from './DebtFields';
import { countLabel, openDebtsFirstDue, settledDebtsOf, type DebtRow } from './debtLabels';
import { DebtScreen } from './DebtScreen';
import { SETTLED_LABEL } from './DebtSummaryCard';
import { NewDebtScreen } from './NewDebtScreen';
import { ProgressBar } from './ProgressBar';
import { useDebts } from './useDebt';

const AVATAR = 40;
const SIDES: readonly OpcionSegmentada<DebtDirection>[] = [
  { key: 'owe', etiqueta: 'Debo', testID: 'deudas-debo' },
  { key: 'owed', etiqueta: 'Me deben', testID: 'deudas-me-deben' },
];

type DebtsBodyProps = { mine: ReturnType<typeof useDebts>; paddingBottom: number; onNew: () => void; onOpenDebt: (debt: Debt) => void };

/** What I owe and what I am owed, by currency, and each debt with its progress. A tap opens its chat. */
function DebtsBody({ mine, paddingBottom, onNew, onOpenDebt }: DebtsBodyProps) {
  const { debts, failed, refreshing, reload } = mine;
  const [side, setSide] = useState<DebtDirection>('owe');
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing && debts !== null} onRefresh={() => void reload()} />}>
      {debts === null ? (
        failed ? <LoadFailed onRetry={() => void reload()} /> : <Loading />
      ) : debts.length === 0 ? (
        <NoDebts onNew={onNew} />
      ) : (
        <>
          <Segmentado opciones={SIDES} valor={side} onCambiar={setSide} />
          {failed ? <Text testID="deudas-sin-conexion" className="mt-3 text-[14px] text-on-surface-variant">Sin conexión: es lo último que se cargó.</Text> : null}
          <DebtsOfSide debts={debts} side={side} onOpenDebt={onOpenDebt} />
        </>
      )}
    </ScrollView>
  );
}

/** «Deudas» (design du-01) as a screen, from the ⋮ of the chat list. */
export function DebtsScreen(props: { jwt: string; onOpenDebt: (debt: Debt) => void; onClose: () => void }) {
  const mine = useDebts(props.jwt);
  const margins = useMargenes();
  const colors = useColores();
  const [creating, setCreating] = useState(false);
  const addButton = (
    <Pressable testID="deudas-nueva" accessibilityRole="button" accessibilityLabel="Nueva deuda" onPress={() => setCreating(true)} className="mr-2 min-h-[48px] flex-row items-center gap-2 rounded-card bg-primary px-4">
      <Plus size={18} color={colors['on-primary']} />
      <Text className="text-[15px] font-semibold text-on-primary">Nueva</Text>
    </Pressable>
  );
  return (
    <DebtScreen title="Deudas" testID="pantalla-deudas" right={addButton} onBack={props.onClose}>
      <DebtsBody mine={mine} paddingBottom={margins.pie + 24} onNew={() => setCreating(true)} onOpenDebt={props.onOpenDebt} />
      {creating ? <NewDebtScreen jwt={props.jwt} onCreated={props.onOpenDebt} onClose={() => setCreating(false)} /> : null}
    </DebtScreen>
  );
}

/** Under «Nueva deuda», which floats over the end of the list (dp). */
const ROOM_FOR_BUTTON = 96;

/**
 * The same debts in the chat list, under the chip «Deudas» (José 10/12: the
 * menu that hid them «no fue nada intuitivo»). `version` changes when a debt
 * appears or goes away; payments arrive live.
 */
export function DebtsPanel(props: { jwt: string; version: string; onOpenDebt: (debt: Debt) => void }) {
  const mine = useDebts(props.jwt, props.version);
  const colors = useColores();
  const [creating, setCreating] = useState(false);
  return (
    <View testID="panel-deudas" className="flex-1">
      <DebtsBody mine={mine} paddingBottom={ROOM_FOR_BUTTON} onNew={() => setCreating(true)} onOpenDebt={props.onOpenDebt} />
      {mine.debts?.length ? (
        <Pressable testID="deudas-nueva-panel" accessibilityRole="button" accessibilityLabel="Nueva deuda" onPress={() => setCreating(true)} className="absolute bottom-5 right-5 h-14 flex-row items-center gap-2 rounded-xl bg-primary px-5 shadow-lg">
          <Plus size={20} color={colors['on-primary']} />
          <Text className="text-[15px] font-semibold text-on-primary">Nueva deuda</Text>
        </Pressable>
      ) : null}
      {creating ? <NewDebtScreen jwt={props.jwt} onCreated={(debt) => { setCreating(false); props.onOpenDebt(debt); }} onClose={() => setCreating(false)} /> : null}
    </View>
  );
}

function DebtsOfSide(props: { debts: readonly Debt[]; side: DebtDirection; onOpenDebt: (debt: Debt) => void }) {
  const { debts, side, onOpenDebt } = props;
  const colors = useColores();
  const [showSettled, setShowSettled] = useState(false);
  const today = limaDayKey(new Date());
  const totals = debtTotals(debts, side, today);
  const settled = settledDebtsOf(debts, side, today);
  const Arrow = showSettled ? ChevronDown : ChevronRight;
  return (
    <>
      <View className="gap-3 px-1 py-5">
        {totals.length === 0 ? <Text testID="deudas-sin-pendientes" className="text-[15px] text-on-surface-variant">{side === 'owe' ? 'No debes nada.' : 'Nadie te debe.'}</Text> : null}
        {totals.map((total, index) => (
          <View key={total.currency} testID={`deudas-total-${total.currency}`}>
            {index === 0 ? <Text className={KICKER}>{side === 'owe' ? 'Debo en total' : 'Me deben en total'}</Text> : null}
            <Text style={TABULAR} className="text-[34px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{debtMoney(total.leftCents, total.currency)}</Text>
            <Text className="text-[15px] text-on-surface-variant">{countLabel(total.count)}</Text>
          </View>
        ))}
      </View>
      <View className="gap-4">
        {openDebtsFirstDue(debts, side, today).map((row) => <DebtCard key={row.debt.id} row={row} today={today} onPress={() => onOpenDebt(row.debt)} />)}
        {settled.length ? (
          <Pressable testID="deudas-pagadas" accessibilityRole="button" accessibilityState={{ expanded: showSettled }} onPress={() => setShowSettled((shown) => !shown)} className="min-h-[48px] flex-row items-center rounded-card border border-outline/20 bg-surface px-4">
            <Text className="flex-1 text-[15px] font-semibold text-on-surface">{`Pagadas · ${settled.length}`}</Text>
            <Arrow size={20} color={colors['on-surface-variant']} />
          </Pressable>
        ) : null}
        {showSettled ? settled.map((row) => <DebtCard key={row.debt.id} row={row} today={today} onPress={() => onOpenDebt(row.debt)} />) : null}
      </View>
    </>
  );
}

function DebtCard({ row, today, onPress }: { row: DebtRow; today: string; onPress: () => void }) {
  const colors = useColores();
  const { debt, summary } = row;
  return (
    <Pressable testID={`deuda-${debt.id}`} accessibilityRole="button" accessibilityLabel={`Abrir la deuda con ${debt.person}`} onPress={onPress} android_ripple={{ color: colors.outline }} className="gap-3 rounded-card border border-outline/20 bg-surface p-4">
      <View className="flex-row items-center gap-3">
        <Avatar nombre={debt.person} tamano={AVATAR} />
        <Text className="min-w-0 flex-1 text-[16px] font-bold text-on-surface" numberOfLines={2}>{debt.person}</Text>
        <View className="max-w-[55%] items-end">
          <Text style={TABULAR} className="text-[18px] font-extrabold text-on-surface" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{debtMoney(summary.leftCents, debt.currency)}</Text>
          <Text style={TABULAR} className="text-[13px] text-on-surface-variant" numberOfLines={1}>{`de ${debtMoney(summary.lentCents, debt.currency)}`}</Text>
        </View>
      </View>
      <ProgressBar percent={summary.percent} />
      <CardFoot row={row} today={today} />
    </Pressable>
  );
}

/** What comes next in a debt: its next payment, how late it is, or that it is paid. */
function CardFoot({ row, today }: { row: DebtRow; today: string }) {
  const colors = useColores();
  const { debt, summary } = row;
  const { nextDue } = summary;
  if (summary.settled) return <Text className="text-[14px] font-semibold text-en-linea">{SETTLED_LABEL}</Text>;
  if (!nextDue) return null;
  if (nextDue.overdue) {
    return (
      <View testID={`deuda-vencida-${debt.id}`} className="self-start rounded-thumb border border-warning/40 bg-warning/10 px-2.5 py-1">
        <Text className="text-[12px] font-bold uppercase text-warning">{`Venció el ${debtDayLabel(nextDue.day, today)}`}</Text>
      </View>
    );
  }
  return (
    <View className="flex-row items-center gap-2">
      <Bell size={16} color={colors['on-surface-variant']} />
      <Text style={TABULAR} className="min-w-0 flex-1 text-[14px] text-on-surface-variant" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{`Próximo pago: ${debtDayLabel(nextDue.day, today)} · ${debtMoney(nextDue.cents, debt.currency)}`}</Text>
    </View>
  );
}

function Loading() {
  return (
    <View testID="deudas-cargando" className="gap-4">
      <View className="h-[52px] rounded-2xl bg-surface-variant" />
      <View className="my-2 h-16 w-1/2 rounded-card bg-surface-variant" />
      {[0, 1].map((index) => <View key={index} className="h-[120px] rounded-card bg-surface-variant" />)}
    </View>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <View testID="deudas-error" className="flex-1 items-center justify-center gap-4 px-6">
      <Text className="text-center text-[16px] text-on-surface">No se pudieron cargar tus deudas. Revisa tu conexión.</Text>
      <View className="w-48"><DebtButton testID="deudas-reintentar" label="Reintentar" onPress={onRetry} /></View>
    </View>
  );
}

function NoDebts({ onNew }: { onNew: () => void }) {
  const colors = useColores();
  return (
    <View testID="deudas-vacio" className="flex-1 items-center justify-center gap-4 px-6">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-primary/10"><HandCoins size={28} color={colors.primary} /></View>
      <Text className="text-center text-[18px] font-semibold text-on-surface">Sin deudas</Text>
      <View className="w-48"><DebtButton testID="deudas-nueva-vacio" label="Nueva deuda" onPress={onNew} /></View>
    </View>
  );
}
